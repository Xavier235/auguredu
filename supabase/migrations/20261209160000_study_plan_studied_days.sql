-- Study plan studied days -> XP leaderboard durability.
-- Code works without this (localStorage fallback auguredu_studied_days_<uid> + auguredu_xp_<uid>).
-- Run whole file in Supabase -> SQL Editor -> Run.
create table if not exists public.study_plan_studied_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  studied_date date not null,
  focus text,
  xp_awarded int not null default 10,
  created_at timestamptz not null default now(),
  unique (user_id, studied_date)
);
alter table public.study_plan_studied_days enable row level security;
drop policy if exists "own studied days" on public.study_plan_studied_days;
create policy "own studied days" on public.study_plan_studied_days
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
grant select, insert, update, delete on public.study_plan_studied_days to authenticated;
-- XP for a studied day flows through xp_events + add_user_xp (existing), kind='study_plan_day', points=10.
