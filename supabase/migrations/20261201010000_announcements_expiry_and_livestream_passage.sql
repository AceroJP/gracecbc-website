-- ============================================================
-- Step 3 & Step 4 schema additions:
-- 1. Optional expiry date on announcements (hidden from public once past)
-- 2. Optional passage_text on livestreams (tap-to-reveal Today's passage)
-- ============================================================

alter table public.announcements
  add column if not exists expires_at date;

alter table public.livestreams
  add column if not exists passage_text text not null default ''
  check (char_length(passage_text) <= 4000);
