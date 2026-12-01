-- ============================================================
-- Prayer requests & rate-limiting tables
-- ============================================================

create table if not exists public.prayer_requests (
  id             uuid        primary key default gen_random_uuid(),
  request_text   text        not null check (char_length(btrim(request_text)) between 1 and 500),
  first_name     text        not null default '' check (char_length(first_name) <= 60),
  is_private     boolean     not null default false,
  status         text        not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  praying_count  integer     not null default 0 check (praying_count >= 0),
  reported_count integer     not null default 0 check (reported_count >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists prayer_requests_public_idx
  on public.prayer_requests (created_at desc)
  where status = 'approved' and is_private = false;

create index if not exists prayer_requests_status_idx
  on public.prayer_requests (status, created_at desc);

alter table public.prayer_requests enable row level security;
revoke all on public.prayer_requests from public, anon, authenticated;

grant select on public.prayer_requests to anon, authenticated;
grant insert on public.prayer_requests to anon, authenticated;
grant update, delete on public.prayer_requests to authenticated;
grant all on public.prayer_requests to service_role;

drop policy if exists "Public can read approved non-private prayer requests" on public.prayer_requests;
create policy "Public can read approved non-private prayer requests"
  on public.prayer_requests for select
  to anon, authenticated
  using (status = 'approved' and is_private = false);

drop policy if exists "Public can submit pending prayer requests" on public.prayer_requests;
create policy "Public can submit pending prayer requests"
  on public.prayer_requests for insert
  to anon, authenticated
  with check (status = 'pending' and praying_count = 0 and reported_count = 0);

drop policy if exists "Admins can read all prayer requests" on public.prayer_requests;
create policy "Admins can read all prayer requests"
  on public.prayer_requests for select
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can update prayer requests" on public.prayer_requests;
create policy "Admins can update prayer requests"
  on public.prayer_requests for update
  to authenticated
  using  ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can delete prayer requests" on public.prayer_requests;
create policy "Admins can delete prayer requests"
  on public.prayer_requests for delete
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- ============================================================
-- Rate limiting & atomic counters (service_role only)
-- ============================================================

create table if not exists public.prayer_request_rate_limits (
  action_key    text        not null,
  request_hash  text        not null,
  bucket_start  timestamptz not null,
  attempt_count integer     not null default 1 check (attempt_count >= 1),
  primary key (action_key, request_hash, bucket_start)
);

alter table public.prayer_request_rate_limits enable row level security;
revoke all on public.prayer_request_rate_limits from public, anon, authenticated;
grant all on public.prayer_request_rate_limits to service_role;

create or replace function public.consume_prayer_rate_limit(
  p_action_key text,
  p_request_hash text,
  p_bucket_start timestamptz,
  p_limit integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_count integer;
begin
  insert into public.prayer_request_rate_limits (action_key, request_hash, bucket_start, attempt_count)
  values (p_action_key, p_request_hash, p_bucket_start, 1)
  on conflict (action_key, request_hash, bucket_start)
  do update set attempt_count = public.prayer_request_rate_limits.attempt_count + 1
  returning attempt_count into new_count;

  return new_count <= p_limit;
end;
$$;

revoke all on function public.consume_prayer_rate_limit(text, text, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.consume_prayer_rate_limit(text, text, timestamptz, integer) to service_role;

create or replace function public.increment_prayer_praying(p_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
begin
  update public.prayer_requests
  set praying_count = praying_count + 1,
      updated_at = now()
  where id = p_id
    and status = 'approved'
    and is_private = false
  returning praying_count into updated_count;

  return updated_count;
end;
$$;

revoke all on function public.increment_prayer_praying(uuid) from public, anon, authenticated;
grant execute on function public.increment_prayer_praying(uuid) to service_role;

create or replace function public.report_prayer_request(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.prayer_requests
  set reported_count = reported_count + 1,
      updated_at = now()
  where id = p_id
    and status = 'approved'
    and is_private = false;

  return found;
end;
$$;

revoke all on function public.report_prayer_request(uuid) from public, anon, authenticated;
grant execute on function public.report_prayer_request(uuid) to service_role;
