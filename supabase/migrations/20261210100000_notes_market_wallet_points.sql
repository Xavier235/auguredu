-- Notes Market: seller wallet (Naira), Premium points, withdrawals.
-- Idempotent — safe to run more than once in Supabase SQL Editor.
-- Run whole file: Supabase -> SQL Editor -> paste -> Run. App falls back to localStorage if missing.

create table if not exists public.user_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  naira_balance int not null default 0,
  pending_naira int not null default 0,
  points_balance int not null default 0,
  bank_name text,
  bank_account_number text,
  bank_account_name text,
  updated_at timestamptz not null default now()
);
alter table public.user_wallets enable row level security;
drop policy if exists "own wallet" on public.user_wallets;
create policy "own wallet" on public.user_wallets
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.user_wallets to authenticated;

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'sale_credit',
  amount_naira int not null default 0,
  amount_points int not null default 0,
  listing_id uuid references public.notes_market_listings(id) on delete set null,
  reference text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_transactions_user_idx on public.wallet_transactions (user_id, created_at desc);
alter table public.wallet_transactions enable row level security;
drop policy if exists "own wallet tx" on public.wallet_transactions;
create policy "own wallet tx" on public.wallet_transactions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert on public.wallet_transactions to authenticated;

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_naira int not null default 0,
  bank_name text not null default '',
  account_number text not null default '',
  account_name text not null default '',
  status text not null default 'Requested',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists withdrawal_requests_user_idx on public.withdrawal_requests (user_id, created_at desc);
alter table public.withdrawal_requests enable row level security;
drop policy if exists "own withdrawals" on public.withdrawal_requests;
create policy "own withdrawals" on public.withdrawal_requests
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.withdrawal_requests to authenticated;
