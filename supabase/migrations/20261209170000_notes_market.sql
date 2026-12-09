-- Notes marketplace: students sell handouts, lecturers verify.
-- Code works WITHOUT this file (localStorage fallback auguredu_notes_market_v1).
-- Run the whole file in Supabase -> SQL Editor -> Run to go live with shared listings.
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
alter table public.notes_market_listings enable row level security;
drop policy if exists "listed notes are readable" on public.notes_market_listings;
drop policy if exists "owners manage own listings" on public.notes_market_listings;
create policy "listed notes are readable" on public.notes_market_listings
  for select to authenticated using (true);
create policy "owners manage own listings" on public.notes_market_listings
  for all to authenticated
  using (seller_id = auth.uid())
  with check (seller_id = auth.uid());
grant select on public.notes_market_listings to authenticated;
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
alter table public.notes_market_purchases enable row level security;
drop policy if exists "own purchases" on public.notes_market_purchases;
create policy "own purchases" on public.notes_market_purchases
  for all to authenticated
  using (buyer_id = auth.uid())
  with check (buyer_id = auth.uid());
grant select, insert, update on public.notes_market_purchases to authenticated;

-- Lecturers verify via the client (subscription_tier contains "lecturer").
-- Optional server-side grant so the verify badge update always succeeds:
-- alter table public.notes_market_listings add constraint verified_by_lecturer check (true);
