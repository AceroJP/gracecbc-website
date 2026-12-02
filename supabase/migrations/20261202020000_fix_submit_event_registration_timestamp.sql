-- ============================================================
-- Fix invalid timestamp syntax in submit_event_registration:
-- date + time at time zone 'Asia/Manila' avoids appending ':00'
-- to an already HH:MM:SS-formatted time column.
-- ============================================================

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

  end_at := ((coalesce(event_row.end_date, event_row.event_date)
    + coalesce(event_row.ends_at, event_row.starts_at)) at time zone 'Asia/Manila');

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
