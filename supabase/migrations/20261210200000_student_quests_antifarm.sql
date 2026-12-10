-- v54 Student Quests — server-safe, anti-farming rewards.
-- Run this once in Supabase SQL Editor before signed-in quest rewards go live.
-- The app falls back to a read-only quest card if these tables/functions are absent.
-- Idempotent — safe to run more than once.

create table if not exists public.quest_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  quest_id text not null,
  quest_date date not null,
  quest_kind text not null check (quest_kind in ('easy', 'hard')),
  set_id text not null,
  questions jsonb not null,
  correct_answers integer[] not null,
  question_count integer not null default 0 check (question_count >= 0),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'submitted', 'reward_pending', 'rewarded', 'quarantined')),
  answers_submitted jsonb,
  score_pct integer check (score_pct between 0 and 100),
  correct_count integer check (correct_count >= 0),
  completion_time_seconds bigint check (completion_time_seconds >= 0),
  blocked_reason text,
  points_awarded integer not null default 0 check (points_awarded >= 0),
  reward_choice text check (reward_choice in ('points', 'premium')),
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, quest_id, quest_date)
);

create index if not exists quest_attempts_user_date_idx on public.quest_attempts (user_id, quest_date desc);
create index if not exists quest_attempts_started_idx on public.quest_attempts (started_at desc);
alter table public.quest_attempts enable row level security;
revoke all on public.quest_attempts from public, anon, authenticated;

create table if not exists public.quest_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  quest_id text not null,
  quest_date date not null,
  quest_kind text not null check (quest_kind in ('easy', 'hard')),
  points_awarded integer not null default 0 check (points_awarded >= 0),
  premium_awarded boolean not null default false,
  reward_choice text not null,
  streak_days integer not null default 0,
  streak_bonus_awarded boolean not null default false,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  unique (user_id, quest_id, quest_date)
);

create index if not exists quest_completions_week_idx on public.quest_completions (created_at desc);
alter table public.quest_completions enable row level security;
revoke all on public.quest_completions from public, anon, authenticated;

create table if not exists public.quest_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  quest_id text not null,
  quest_date date not null,
  quest_kind text not null check (quest_kind in ('easy', 'hard')),
  reward_choice text not null,
  points_awarded integer not null default 0 check (points_awarded >= 0),
  premium_awarded boolean not null default false,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  unique (user_id, quest_id, quest_date)
);

create index if not exists quest_claims_created_idx on public.quest_claims (created_at desc);
create index if not exists quest_claims_user_month_idx on public.quest_claims (user_id, quest_kind, created_at desc);
alter table public.quest_claims enable row level security;
revoke all on public.quest_claims from public, anon, authenticated;

create table if not exists public.quest_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  last_claim_date date,
  last_bonus_on date,
  total_points integer not null default 0 check (total_points >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.quest_progress enable row level security;
revoke all on public.quest_progress from public, anon, authenticated;

create or replace function public.claim_easy_quest_reward(
  p_user_id uuid,
  p_quest_id text,
  p_quest_date date,
  p_score_pct integer,
  p_points integer
)
returns table (status text, points_awarded integer, streak_days integer, bonus_awarded boolean, idempotent boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.quest_attempts%rowtype;
  v_completion public.quest_completions%rowtype;
  v_progress public.quest_progress%rowtype;
  v_bonus integer := 0;
  v_streak integer := 1;
  v_total_points integer;
  v_week_start timestamptz := date_trunc('week', now());
  v_easy_week_count integer;
  v_recent_claims integer;
begin
  if p_points <> 100 or p_score_pct < 70 then
    raise exception 'Blocked: easy quest requires 70%% or more and exactly 100 note points.';
  end if;

  select * into v_attempt
  from public.quest_attempts
  where user_id = p_user_id and quest_id = p_quest_id and quest_date = p_quest_date
  for update;
  if not found or v_attempt.quest_kind <> 'easy' or coalesce(v_attempt.score_pct, -1) < 70 then
    raise exception 'Blocked: a saved passing easy quest is required before any reward.';
  end if;

  select * into v_completion
  from public.quest_completions
  where user_id = p_user_id and quest_id = p_quest_id and quest_date = p_quest_date
  for update;
  if found then
    return query select 'already_claimed'::text, v_completion.points_awarded, v_completion.streak_days, v_completion.streak_bonus_awarded, true;
    return;
  end if;

  select count(*) into v_easy_week_count
  from public.quest_claims
  where user_id = p_user_id and quest_kind = 'easy' and created_at >= v_week_start;
  if v_easy_week_count >= 5 then
    raise exception 'Blocked: easy quest rewards are capped at five per calendar week.';
  end if;

  select count(*) into v_recent_claims
  from public.quest_claims
  where user_id = p_user_id and created_at > now() - interval '1 minute';
  if v_recent_claims >= 5 then
    raise exception 'Blocked: too many quest claims in a short time.';
  end if;

  insert into public.quest_progress (user_id, current_streak, best_streak, total_points)
  values (p_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;

  select * into v_progress
  from public.quest_progress
  where user_id = p_user_id
  for update;
  if v_progress.last_claim_date is null or v_progress.last_claim_date < p_quest_date - interval '1 day' then
    v_streak := 1;
  elsif v_progress.last_claim_date = p_quest_date then
    v_streak := greatest(v_progress.current_streak, 1);
  else
    v_streak := v_progress.current_streak + 1;
  end if;
  if (v_streak % 7 = 0) and (v_progress.last_bonus_on is distinct from p_quest_date) then
    v_bonus := 250;
  end if;
  v_total_points := p_points + v_bonus;

  insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
  values (p_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;
  update public.user_wallets
  set points_balance = points_balance + v_total_points,
      updated_at = now()
  where user_id = p_user_id;

  insert into public.quest_completions
    (user_id, quest_id, quest_date, quest_kind, points_awarded, premium_awarded, reward_choice, streak_days, streak_bonus_awarded, idempotency_key)
  values
    (p_user_id, p_quest_id, p_quest_date, 'easy', v_total_points, false, 'points', v_streak, v_bonus > 0,
     'quest-easy:' || p_user_id::text || ':' || p_quest_id || ':' || p_quest_date::text || ':points');

  insert into public.quest_claims
    (user_id, quest_id, quest_date, quest_kind, reward_choice, points_awarded, premium_awarded, idempotency_key)
  values
    (p_user_id, p_quest_id, p_quest_date, 'easy', 'points', v_total_points, false,
     'quest-easy:' || p_user_id::text || ':' || p_quest_id || ':' || p_quest_date::text || ':points');

  insert into public.wallet_transactions
    (user_id, kind, amount_naira, amount_points, reference)
  values
    (p_user_id, 'quest_points', 0, v_total_points, p_quest_id);

  update public.quest_progress
  set current_streak = v_streak,
      best_streak = greatest(best_streak, v_streak),
      last_claim_date = p_quest_date,
      last_bonus_on = case when v_bonus > 0 then p_quest_date else last_bonus_on end,
      total_points = total_points + v_total_points,
      updated_at = now()
  where user_id = p_user_id;

  update public.quest_attempts
  set status = 'rewarded',
      points_awarded = v_total_points,
      reward_choice = 'points',
      updated_at = now()
  where id = v_attempt.id;

  return query select 'claimed'::text, v_total_points, v_streak, v_bonus > 0, false;
end;
$$;

create or replace function public.claim_hard_quest_reward(
  p_user_id uuid,
  p_quest_id text,
  p_quest_date date,
  p_choice text,
  p_points integer,
  p_score_pct integer
)
returns table (status text, points_awarded integer, premium_awarded boolean, streak_days integer, bonus_awarded boolean, idempotent boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.quest_attempts%rowtype;
  v_completion public.quest_completions%rowtype;
  v_progress public.quest_progress%rowtype;
  v_bonus integer := 0;
  v_streak integer := 1;
  v_points integer := 0;
  v_month_start timestamptz := date_trunc('month', now());
  v_hard_month_count integer;
  v_recent_claims integer;
  v_profile_count integer;
begin
  if p_choice not in ('points', 'premium') or p_points <> 5000 or p_score_pct < 90 then
    raise exception 'Blocked: hard quest requires 90%% or more and exactly the approved reward.';
  end if;

  select * into v_attempt
  from public.quest_attempts
  where user_id = p_user_id and quest_id = p_quest_id and quest_date = p_quest_date
  for update;
  if not found or v_attempt.quest_kind <> 'hard' or coalesce(v_attempt.score_pct, -1) < 90 then
    raise exception 'Blocked: a saved passing very-hard quest is required before any reward.';
  end if;

  select * into v_completion
  from public.quest_completions
  where user_id = p_user_id and quest_id = p_quest_id and quest_date = p_quest_date
  for update;
  if found then
    return query select 'already_claimed'::text, v_completion.points_awarded, v_completion.premium_awarded, v_completion.streak_days, v_completion.streak_bonus_awarded, true;
    return;
  end if;

  select count(*) into v_hard_month_count
  from public.quest_claims
  where user_id = p_user_id and quest_kind = 'hard' and created_at >= v_month_start;
  if v_hard_month_count >= 1 then
    raise exception 'Blocked: the hard quest top reward is limited to once per calendar month.';
  end if;

  select count(*) into v_recent_claims
  from public.quest_claims
  where user_id = p_user_id and created_at > now() - interval '1 minute';
  if v_recent_claims >= 5 then
    raise exception 'Blocked: too many quest claims in a short time.';
  end if;

  insert into public.quest_progress (user_id, current_streak, best_streak, total_points)
  values (p_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;

  select * into v_progress
  from public.quest_progress
  where user_id = p_user_id
  for update;
  if v_progress.last_claim_date is null or v_progress.last_claim_date < p_quest_date - interval '1 day' then
    v_streak := 1;
  elsif v_progress.last_claim_date = p_quest_date then
    v_streak := greatest(v_progress.current_streak, 1);
  else
    v_streak := v_progress.current_streak + 1;
  end if;
  if (v_streak % 7 = 0) and (v_progress.last_bonus_on is distinct from p_quest_date) then
    v_bonus := 250;
  end if;
  if p_choice = 'points' then
    v_points := p_points + v_bonus;
    insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
    values (p_user_id, 0, 0, 0)
    on conflict (user_id) do nothing;
    update public.user_wallets
    set points_balance = points_balance + v_points,
        updated_at = now()
    where user_id = p_user_id;
  end if;

  if p_choice = 'premium' then
    update public.profiles
    set subscription_tier = 'lecturer',
        subscription_expires_at = greatest(now(), coalesce(subscription_expires_at, now())) + interval '30 days'
    where id = p_user_id;
    get diagnostics v_profile_count = row_count;
    if v_profile_count <> 1 then
      raise exception 'Blocked: profile not found for premium reward.';
    end if;
  end if;

  insert into public.quest_completions
    (user_id, quest_id, quest_date, quest_kind, points_awarded, premium_awarded, reward_choice, streak_days, streak_bonus_awarded, idempotency_key)
  values
    (p_user_id, p_quest_id, p_quest_date, 'hard', v_points, p_choice = 'premium', p_choice, v_streak, v_bonus > 0,
     'quest-hard:' || p_user_id::text || ':' || p_quest_id || ':' || p_quest_date::text || ':' || p_choice);

  insert into public.quest_claims
    (user_id, quest_id, quest_date, quest_kind, reward_choice, points_awarded, premium_awarded, idempotency_key)
  values
    (p_user_id, p_quest_id, p_quest_date, 'hard', p_choice, v_points, p_choice = 'premium',
     'quest-hard:' || p_user_id::text || ':' || p_quest_id || ':' || p_quest_date::text || ':' || p_choice);

  if p_choice = 'points' then
    insert into public.wallet_transactions
      (user_id, kind, amount_naira, amount_points, reference)
    values
      (p_user_id, 'quest_points', 0, v_points, p_quest_id);
  end if;

  update public.quest_progress
  set current_streak = v_streak,
      best_streak = greatest(best_streak, v_streak),
      last_claim_date = p_quest_date,
      last_bonus_on = case when v_bonus > 0 then p_quest_date else last_bonus_on end,
      total_points = total_points + v_points,
      updated_at = now()
  where user_id = p_user_id;

  update public.quest_attempts
  set status = 'rewarded',
      points_awarded = v_points,
      reward_choice = p_choice,
      updated_at = now()
  where id = v_attempt.id;

  return query select 'claimed'::text, v_points, p_choice = 'premium', v_streak, v_bonus > 0, false;
end;
$$;

revoke all on function public.claim_easy_quest_reward(uuid, text, date, integer, integer) from public, anon, authenticated;
revoke all on function public.claim_hard_quest_reward(uuid, text, date, text, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_easy_quest_reward(uuid, text, date, integer, integer) to service_role;
grant execute on function public.claim_hard_quest_reward(uuid, text, date, text, integer, integer) to service_role;

-- Direct reads stay closed: only server code with auth + service role can touch these rows.
