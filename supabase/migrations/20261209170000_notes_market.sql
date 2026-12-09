-- Notes marketplace: students sell handouts, lecturers verify.
-- Code works WITHOUT this file (localStorage fallback auguredu_notes_market_v1).
-- Run the whole file in Supabase -> SQL Editor -> Run to go live with shared listings.
-- Debola: run this ONE file whole. Idempotent — safe to run more than once.
-- First 15 lines paste instruction: copy everything from this comment down to the last line,
-- paste in Supabase SQL Editor, press Run. The app will switch to "Shared across devices"
-- automatically on the next visit — no code change needed.

create table if not exists public.notes_market_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid references auth.users(id) on delete set null,
  seller_name text not null default 'Student',
  title text not null,
  course_code text not null,
  subject text not null default 'General',
  description text not null default '',
  content text not null,
  price_naira int not null default 0,
  verified boolean not null default false,
  verified_by text,
  created_at timestamptz not null default now()
);
create index if not exists notes_market_listings_course_idx on public.notes_market_listings (course_code);
create index if not exists notes_market_listings_subject_idx on public.notes_market_listings (subject);
create index if not exists notes_market_listings_created_idx on public.notes_market_listings (created_at desc);
alter table public.notes_market_listings enable row level security;
drop policy if exists "listed notes are readable" on public.notes_market_listings;
drop policy if exists "guest read" on public.notes_market_listings;
drop policy if exists "owners manage own listings" on public.notes_market_listings;
drop policy if exists "lecturers verify" on public.notes_market_listings;
create policy "listed notes are readable" on public.notes_market_listings
  for select to authenticated using (true);
create policy "guest read" on public.notes_market_listings
  for select to anon using (true);
create policy "owners manage own listings" on public.notes_market_listings
  for all to authenticated
  using (seller_id = auth.uid())
  with check (seller_id = auth.uid());
-- Lecturers (profiles.subscription_tier contains "lecturer") may flag verified.
create policy "lecturers verify" on public.notes_market_listings
  for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.subscription_tier ilike '%lecturer%'))
  with check (true);
grant select on public.notes_market_listings to authenticated, anon;
grant insert, update, delete on public.notes_market_listings to authenticated;

create table if not exists public.notes_market_purchases (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.notes_market_listings(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  amount_naira int not null default 0,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);
create index if not exists notes_market_purchases_buyer_idx on public.notes_market_purchases (buyer_id);
create index if not exists notes_market_purchases_listing_idx on public.notes_market_purchases (listing_id);
alter table public.notes_market_purchases enable row level security;
drop policy if exists "own purchases" on public.notes_market_purchases;
drop policy if exists "sellers see sales" on public.notes_market_purchases;
create policy "own purchases" on public.notes_market_purchases
  for all to authenticated
  using (buyer_id = auth.uid())
  with check (buyer_id = auth.uid());
-- Sellers can see who bought their listings (read-only).
create policy "sellers see sales" on public.notes_market_purchases
  for select to authenticated
  using (exists (select 1 from public.notes_market_listings l where l.id = listing_id and l.seller_id = auth.uid()));
grant select, insert, update on public.notes_market_purchases to authenticated;

-- Seed the 3 demo listings once, idempotently (they are also the on-device seeds).
insert into public.notes_market_listings (id, seller_name, title, course_code, subject, description, content, price_naira, verified, verified_by, created_at)
values
  ('a0000000-0000-4000-8000-000000000001', 'Debola (demo)', 'MTH 201 — Calculus cheat sheet', 'MTH 201', 'Mathematics', 'Limits, differentiation and integration with worked examples from last semester''s exams.', E'Calculus cheat sheet:\n1. Limits: factorise, cancel, substitute.\n2. Differentiation: product, quotient and chain rules.\n3. Integration: reverse of the above; substitution and parts.\nPractice: differentiate x^3 ln x; integrate 2x e^(x^2).', 0, true, 'Lecturer review', now() - interval '3 days'),
  ('a0000000-0000-4000-8000-000000000002', 'Aisha (demo)', 'PHY 102 — Mechanics summary', 'PHY 102', 'Physics', 'Newton''s laws, work-energy and moments, with thirty past-question drills.', E'Mechanics summary:\n- F = ma, momentum p = mv, work W = Fd.\n- Energy: KE = 1/2 mv^2, PE = mgh.\n- 30 past-question drills with short answers included.', 1500, false, null, now() - interval '2 days'),
  ('a0000000-0000-4000-8000-000000000003', 'Tobi (demo)', 'CSC 301 — Database design notes', 'CSC 301', 'Computer Science', 'ER diagrams, normalisation to 3NF, and SQL joins — clean and exam-focused.', E'Database design:\n1. ER modelling: entities, attributes, relationships, keys.\n2. Normal forms: 1NF → 2NF → 3NF examples.\n3. SQL: SELECT, JOIN, GROUP BY, subqueries.\nDerby tip: normalise before you model.', 2000, true, 'Lecturer review', now() - interval '1 day')
on conflict (id) do nothing;
