-- ============================================================
-- Livestreams table
-- Stores Sunday service streams managed via /admin/livestream.
-- The landing page builder controls section visibility & styling;
-- this table is the source-of-truth for the actual video entries.
-- ============================================================

create sequence public.livestream_sort_seq;

create table public.livestreams (
  id            uuid        primary key default gen_random_uuid(),
  title         text        not null check (char_length(btrim(title)) between 1 and 200),
  youtube_url   text        not null check (char_length(btrim(youtube_url)) between 1 and 2048),
  service_date  date        not null,
  speaker       text        not null default '' check (char_length(speaker) <= 150),
  passage       text        not null default '' check (char_length(passage) <= 200),
  is_live       boolean     not null default false,
  sort_order    bigint      not null default nextval('public.livestream_sort_seq'),
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter sequence public.livestream_sort_seq owned by public.livestreams.sort_order;

-- Only one stream may be "live" at a time
create unique index livestreams_single_live_idx
  on public.livestreams (is_live)
  where is_live = true;

create index livestreams_active_order_idx
  on public.livestreams (sort_order, id)
  where archived_at is null;

-- RLS
alter table public.livestreams enable row level security;
revoke all on public.livestreams from public, anon, authenticated;
revoke all on sequence public.livestream_sort_seq from public, anon, authenticated;

grant select                   on public.livestreams to anon, authenticated;
grant insert, update, delete   on public.livestreams to authenticated;
grant usage                    on sequence public.livestream_sort_seq to authenticated;
grant all                      on public.livestreams to service_role;

create policy "Public can read active livestreams"
  on public.livestreams for select
  to anon, authenticated
  using (archived_at is null);

create policy "Admins can read all livestreams"
  on public.livestreams for select
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "Admins can create livestreams"
  on public.livestreams for insert
  to authenticated
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "Admins can update livestreams"
  on public.livestreams for update
  to authenticated
  using  ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "Admins can delete livestreams"
  on public.livestreams for delete
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- ============================================================
-- Helper: reorder (swap sort_order with neighbour)
-- ============================================================
create function public.move_livestream(stream_id uuid, direction text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_order bigint;
  neighbor_id   uuid;
  neighbor_order bigint;
begin
  if (select auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin'
    or direction not in ('up', 'down') or direction is null then
    return false;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(830247519);
  select sort_order into current_order
    from public.livestreams
    where id = stream_id and archived_at is null for update;
  if not found then return false; end if;

  if direction = 'up' then
    select id, sort_order into neighbor_id, neighbor_order
      from public.livestreams
      where archived_at is null and (sort_order, id) < (current_order, stream_id)
      order by sort_order desc, id desc limit 1 for update;
  else
    select id, sort_order into neighbor_id, neighbor_order
      from public.livestreams
      where archived_at is null and (sort_order, id) > (current_order, stream_id)
      order by sort_order, id limit 1 for update;
  end if;
  if neighbor_id is null then return false; end if;

  update public.livestreams
    set sort_order = case when id = stream_id then neighbor_order else current_order end,
        updated_at = now()
    where id in (stream_id, neighbor_id) and archived_at is null;
  return found;
end;
$$;
