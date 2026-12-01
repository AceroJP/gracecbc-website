-- Announcement studio controls. Existing announcements remain visible and
-- unscheduled; archived rows stay archived.
alter table public.announcements
  add column if not exists visible boolean not null default true,
  add column if not exists pinned_at timestamptz,
  add column if not exists publish_at timestamptz;

-- The earlier expiry migration used a date. Preserve existing values while
-- allowing church-local date/time scheduling going forward.
alter table public.announcements
  alter column expires_at type timestamptz
  using case when expires_at is null then null else expires_at::timestamptz end;

create unique index if not exists announcements_one_pinned_idx
  on public.announcements (pinned_at)
  where pinned_at is not null;

create index if not exists announcements_public_order_idx
  on public.announcements (visible, archived_at, publish_at, pinned_at desc, created_at desc)
  where archived_at is null and visible = true;

drop policy if exists "Public can read published announcements" on public.announcements;
create policy "Public can read published announcements"
  on public.announcements for select to anon, authenticated
  using (
    archived_at is null
    and visible = true
    and (publish_at is null or publish_at <= now())
    and (expires_at is null or expires_at > now())
  );
