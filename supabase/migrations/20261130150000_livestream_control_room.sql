-- ============================================================
-- Livestream Control Room extensions
-- Adds draft-ready fields (service_time, is_published, duration_label, service_flow),
-- relaxes draft constraints so empty/partial drafts auto-save cleanly,
-- restricts public RLS to live, published, or upcoming streams,
-- and adds public.livestream_settings for the church YouTube channel URL.
-- ============================================================

alter table public.livestreams
  drop constraint if exists livestreams_title_check,
  drop constraint if exists livestreams_youtube_url_check;

alter table public.livestreams
  alter column title set default '',
  alter column youtube_url set default '',
  alter column service_date drop not null;

alter table public.livestreams
  add column if not exists service_time text not null default '',
  add column if not exists is_published boolean not null default false,
  add column if not exists duration_label text not null default '',
  add column if not exists service_flow jsonb not null default '[]'::jsonb;

alter table public.livestreams
  drop constraint if exists livestreams_title_length_check,
  drop constraint if exists livestreams_youtube_url_length_check,
  drop constraint if exists livestreams_service_time_length_check,
  drop constraint if exists livestreams_duration_label_length_check,
  drop constraint if exists livestreams_live_requires_details;

alter table public.livestreams
  add constraint livestreams_title_length_check check (char_length(title) <= 200),
  add constraint livestreams_youtube_url_length_check check (char_length(youtube_url) <= 2048),
  add constraint livestreams_service_time_length_check check (char_length(service_time) <= 10),
  add constraint livestreams_duration_label_length_check check (char_length(duration_label) <= 20),
  add constraint livestreams_live_requires_details check (
    (not is_live)
    or (char_length(btrim(title)) > 0 and char_length(btrim(youtube_url)) > 0)
  );

drop policy if exists "Public can read active livestreams" on public.livestreams;
drop policy if exists "Public can read visible livestreams" on public.livestreams;

create policy "Public can read visible livestreams"
  on public.livestreams for select
  to anon, authenticated
  using (
    archived_at is null
    and (
      is_live = true
      or is_published = true
      or (service_date is not null and service_date >= current_date)
    )
  );

-- ============================================================
-- Singleton settings table for Church YouTube channel URL
-- ============================================================
create table if not exists public.livestream_settings (
  id                  boolean     primary key default true check (id),
  youtube_channel_url text        not null default '' check (char_length(youtube_channel_url) <= 2048),
  updated_at          timestamptz not null default now()
);

alter table public.livestream_settings enable row level security;
revoke all on public.livestream_settings from public, anon, authenticated;

grant select                 on public.livestream_settings to anon, authenticated;
grant insert, update         on public.livestream_settings to authenticated;
grant all                    on public.livestream_settings to service_role;

drop policy if exists "Public can read livestream settings" on public.livestream_settings;
create policy "Public can read livestream settings"
  on public.livestream_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can insert livestream settings" on public.livestream_settings;
create policy "Admins can insert livestream settings"
  on public.livestream_settings for insert
  to authenticated
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can update livestream settings" on public.livestream_settings;
create policy "Admins can update livestream settings"
  on public.livestream_settings for update
  to authenticated
  using  ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
