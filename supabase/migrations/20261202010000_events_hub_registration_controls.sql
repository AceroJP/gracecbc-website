-- Events hub registration controls. Existing events remain open/closed according
-- to registration_enabled; the new columns are additive and safe for old rows.
alter table public.events
  add column if not exists registration_open boolean not null default false,
  add column if not exists registration_closes_at timestamptz;

update public.events
   set registration_open = registration_enabled
 where registration_open = false and registration_enabled = true;

alter table public.event_registrations
  add column if not exists attendees integer not null default 1,
  add column if not exists checked_in_at timestamptz;

alter table public.event_registrations
  add constraint event_registrations_attendees_positive_check
  check (attendees > 0);

create index if not exists event_registrations_event_checked_in_idx
  on public.event_registrations (event_id, checked_in_at);

-- Keep the public registration RPC authoritative. Event dates and times are
-- interpreted in the church timezone, while stored timestamps remain UTC.
create or replace function public.submit_event_registration(
  p_event_id uuid,
  p_answers jsonb,
  p_form_snapshot jsonb,
  p_attendees integer default 1
)
returns table (status text, registration_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_row public.events%rowtype;
  attendee_count bigint;
  new_registration_id uuid;
  end_at timestamptz;
begin
  if jsonb_typeof(p_answers) <> 'object'
    or jsonb_typeof(p_form_snapshot) <> 'array'
    or p_attendees is null or p_attendees < 1 or p_attendees > 100 then
    return query select 'invalid'::text, null::uuid;
    return;
  end if;

  select * into event_row from public.events where id = p_event_id for update;
  if not found or event_row.archived_at is not null
    or not coalesce(event_row.registration_open, event_row.registration_enabled) then
    return query select 'unavailable'::text, null::uuid;
    return;
  end if;

  if event_row.registration_fields is distinct from p_form_snapshot then
    return query select 'form_changed'::text, null::uuid;
    return;
  end if;

  end_at := (((coalesce(event_row.end_date, event_row.event_date))::text || ' ' ||
    coalesce(event_row.ends_at, event_row.starts_at)::text || ':00 Asia/Manila')::timestamptz);

  if now() >= end_at
    or (event_row.registration_closes_at is not null and now() >= event_row.registration_closes_at)
    or (event_row.registration_deadline is not null and
        (now() at time zone 'Asia/Manila')::date > event_row.registration_deadline) then
    return query select 'closed'::text, null::uuid;
    return;
  end if;

  if event_row.registration_capacity is not null then
    select coalesce(sum(attendees), 0) into attendee_count
      from public.event_registrations where event_id = p_event_id;
    if attendee_count + p_attendees > event_row.registration_capacity then
      return query select 'full'::text, null::uuid;
      return;
    end if;
  end if;

  insert into public.event_registrations (event_id, answers, form_snapshot, attendees)
  values (p_event_id, p_answers, p_form_snapshot, p_attendees)
  returning id into new_registration_id;

  return query select 'submitted'::text, new_registration_id;
end;
$$;

revoke all on function public.submit_event_registration(uuid, jsonb, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.submit_event_registration(uuid, jsonb, jsonb, integer)
  to service_role;

grant update on table public.events to authenticated;
create policy "Admins can update event registration controls"
  on public.events for update to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
