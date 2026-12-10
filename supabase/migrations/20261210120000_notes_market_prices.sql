-- University-standard pricing (1 pt = ₦1) + mini header cover support.
-- Idempotent — safe to run more than once. Code works without this file
-- (localStorage fallback); run to sync shared prices + cover_url column.
alter table public.notes_market_listings add column if not exists cover_url text;
-- Lower PHY 102 to handout standard ₦800; keep CSC 301 ₦2,000 as premium set.
update public.notes_market_listings set price_naira = 800 where id = 'a0000000-0000-4000-8000-000000000002';
-- Add ENG 101 handout at ₦500.
insert into public.notes_market_listings (id, seller_name, title, course_code, subject, description, content, price_naira, verified, verified_by, created_at)
values
  ('a0000000-0000-4000-8000-000000000004', 'Fatima (demo)', 'ENG 101 — Effective communication notes', 'ENG 101', 'English', 'Essay structure, comprehension drills and exam-day tips for first-year English.', E'Effective communication:\n1. Essay plan: intro, 3 body points, conclusion.\n2. Comprehension: skim, note questions, answer in own words.\n3. Exam tips: allocate 10 mins reading, outline before writing.', 500, false, null, now() - interval '12 hours')
on conflict (id) do update set price_naira = 500;
