-- v57 (1/2): Weekly top-5 monthly bonus.
-- Top 5 earners at month-end keep 5,000 NOTE points (Notes Marketplace
-- only, never withdrawable cash) if they stay in the top 5. One payout
-- per user per calendar month. Service-role only, idempotent RPC.
create table if not exists public.quest_leaderboard_payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month_key text not null,
  rank integer not null check (rank between 1 and 5),
  points_awarded integer not null default 5000,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  unique (user_id, month_key)
);
alter table public.quest_leaderboard_payouts enable row level security;
revoke all on table public.quest_leaderboard_payouts from public, anon, authenticated;
grant all on table public.quest_leaderboard_payouts to service_role;

create or replace function public.claim_leaderboard_bonus(
  p_user_id uuid,
  p_month_key text,
  p_rank integer,
  p_points integer
)
returns table (status text, points_awarded integer, idempotent boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.quest_leaderboard_payouts%rowtype;
begin
  if p_month_key !~ '^\d{4}-\d{2}$' or p_rank < 1 or p_rank > 5 or p_points <> 5000 then
    raise exception 'Blocked: leaderboard bonus requires a valid month, rank 1-5 and exactly 5,000 note points.';
  end if;

  select * into v_existing
  from public.quest_leaderboard_payouts
  where user_id = p_user_id and month_key = p_month_key
  for update;
  if found then
    return query select 'already_paid'::text, v_existing.points_awarded, true;
    return;
  end if;

  insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
  values (p_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;
  update public.user_wallets
  set points_balance = points_balance + p_points,
      updated_at = now()
  where user_id = p_user_id;

  insert into public.quest_leaderboard_payouts (user_id, month_key, rank, points_awarded, idempotency_key)
  values (p_user_id, p_month_key, p_rank, p_points,
          'leaderboard-bonus:' || p_user_id::text || ':' || p_month_key);

  insert into public.wallet_transactions
    (user_id, kind, amount_naira, amount_points, reference)
  values
    (p_user_id, 'leaderboard_bonus', 0, p_points, 'leaderboard-bonus:' || p_month_key);

  return query select 'paid'::text, p_points, false;
end;
$$;

revoke all on function public.claim_leaderboard_bonus(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_leaderboard_bonus(uuid, text, integer, integer) to service_role;

-- v57 (2/2): Beat Augur AI ("You can't beat me").
-- Two halls, auto-selected by academic stage: University hall
-- (100-400 level) and exam hall JAMB | WAEC | NECO. Rewards and daily
-- caps are per hall. Timed battle: 10 questions vs an adaptive AI
-- score target. Wins pay note-only points (200 first win/day, 50
-- later, max 3 rewarded wins/day); a loss pays 10 consolation points
-- once/day. Max 10 battles per day per hall. Server scores from saved
-- correct_answers only; bot-speed runs are quarantined by the server
-- functions. Per-hall monthly top-5 pays 5,000 note points if
-- maintained, one payout per user per hall per month.
create table if not exists public.beat_augur_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  battle_date date not null,
  round_no integer not null default 1,
  hall text not null default 'university' check (hall in ('university','jamb','waec','neco')),
  set_id text,
  questions jsonb not null,
  correct_answers jsonb not null,
  ai_target integer not null,
  status text not null default 'in_progress',
  score_pct integer,
  beat_ai boolean not null default false,
  points_awarded integer not null default 0,
  blocked_reason text,
  idempotency_key text unique,
  submitted_at timestamptz,
  started_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.beat_augur_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  battle_date date not null,
  hall text not null default 'university' check (hall in ('university','jamb','waec','neco')),
  battles_played integer not null default 0,
  rewarded_wins integer not null default 0,
  consolation_awarded boolean not null default false,
  best_score_pct integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, battle_date, hall)
);
alter table public.beat_augur_attempts enable row level security;
alter table public.beat_augur_daily enable row level security;
revoke all on table public.beat_augur_attempts from public, anon, authenticated;
revoke all on table public.beat_augur_daily from public, anon, authenticated;
grant all on table public.beat_augur_attempts to service_role;
grant all on table public.beat_augur_daily to service_role;

-- v57 (2b): per-hall monthly top-5 payouts for Beat Augur.
create table if not exists public.beat_leaderboard_payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month_key text not null,
  hall text not null check (hall in ('university','jamb','waec','neco')),
  rank integer not null check (rank between 1 and 5),
  points_awarded integer not null default 5000,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  unique (user_id, month_key, hall)
);
alter table public.beat_leaderboard_payouts enable row level security;
revoke all on table public.beat_leaderboard_payouts from public, anon, authenticated;
grant all on table public.beat_leaderboard_payouts to service_role;

create or replace function public.claim_beat_leaderboard_bonus(
  p_user_id uuid,
  p_month_key text,
  p_hall text,
  p_rank integer,
  p_points integer
)
returns table (status text, points_awarded integer, idempotent boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.beat_leaderboard_payouts%rowtype;
begin
  if p_month_key !~ '^\d{4}-\d{2}$' or p_hall not in ('university','jamb','waec','neco')
     or p_rank < 1 or p_rank > 5 or p_points <> 5000 then
    raise exception 'Blocked: beat leaderboard bonus requires a valid month, hall, rank 1-5 and exactly 5,000 note points.';
  end if;

  select * into v_existing
  from public.beat_leaderboard_payouts
  where user_id = p_user_id and month_key = p_month_key and hall = p_hall
  for update;
  if found then
    return query select 'already_paid'::text, v_existing.points_awarded, true;
    return;
  end if;

  insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
  values (p_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;
  update public.user_wallets
  set points_balance = points_balance + p_points,
      updated_at = now()
  where user_id = p_user_id;

  insert into public.beat_leaderboard_payouts (user_id, month_key, hall, rank, points_awarded, idempotency_key)
  values (p_user_id, p_month_key, p_hall, p_rank, p_points,
          'beat-leaderboard-bonus:' || p_user_id::text || ':' || p_month_key || ':' || p_hall);

  insert into public.wallet_transactions
    (user_id, kind, amount_naira, amount_points, reference)
  values
    (p_user_id, 'beat_leaderboard_bonus', 0, p_points, 'beat-leaderboard-bonus:' || p_month_key || ':' || p_hall);

  return query select 'paid'::text, p_points, false;
end;
$$;

revoke all on function public.claim_beat_leaderboard_bonus(uuid, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_beat_leaderboard_bonus(uuid, text, text, integer, integer) to service_role;
