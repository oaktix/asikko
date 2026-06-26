-- ============================================================
-- STORAGE BUCKETS (fix: image uploads failing — buckets missing)
-- ASIKKO
-- Created: 2026-07-04
-- ============================================================
--
-- BUG: the app uploads to four storage buckets but NONE existed in the project,
-- so every upload failed ("Bucket not found"):
--   * event-banners       — event creation (client-side, authenticated)
--   * portfolio-images     — professional portfolio (client-side, authenticated)
--   * professional-images  — professional registration + settings (client-side)
--   * qr-codes             — ticket QR codes (server-side, service role)
--
-- This creates all four as PUBLIC buckets (their URLs are embedded in pages,
-- tickets and emails) and adds RLS policies on storage.objects so authenticated
-- users can upload to the three client-side buckets. qr-codes is written only by
-- the service-role client (checkout / webhook), which bypasses RLS, so it needs
-- no write policy — only public read (handled by the public bucket flag).
-- ─────────────────────────────────────────────────────────────

-- 1. Buckets -------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values
  ('event-banners',      'event-banners',      true, 10485760),   -- 10 MB
  ('portfolio-images',   'portfolio-images',   true, 52428800),   -- 50 MB (images/video)
  ('professional-images','professional-images',true, 10485760),   -- 10 MB
  ('qr-codes',           'qr-codes',           true, 5242880)     -- 5 MB
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit;

-- 2. RLS policies on storage.objects for the client-uploaded buckets -----
-- (storage.objects already has RLS enabled by Supabase.)
drop policy if exists "app media public read" on storage.objects;
create policy "app media public read"
  on storage.objects for select
  using (bucket_id in ('event-banners', 'portfolio-images', 'professional-images', 'qr-codes'));

drop policy if exists "app media authenticated insert" on storage.objects;
create policy "app media authenticated insert"
  on storage.objects for insert to authenticated
  with check (bucket_id in ('event-banners', 'portfolio-images', 'professional-images'));

drop policy if exists "app media authenticated update" on storage.objects;
create policy "app media authenticated update"
  on storage.objects for update to authenticated
  using (bucket_id in ('event-banners', 'portfolio-images', 'professional-images'))
  with check (bucket_id in ('event-banners', 'portfolio-images', 'professional-images'));

drop policy if exists "app media authenticated delete" on storage.objects;
create policy "app media authenticated delete"
  on storage.objects for delete to authenticated
  using (bucket_id in ('event-banners', 'portfolio-images', 'professional-images'));
