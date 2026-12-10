-- Academic stage learning: per-user stage state (suggestion, snooze, auto-update toggle)
-- Rules-based: suggestions come from inferAcademicStage(); server stores only durable state.
-- NOTE: do NOT run until owner approves (pending manual SQL run).

create table if not exists public.academic_stage_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_stage text,
  suggested_next text,
  auto_update boolean not null default false,
  dismissed_until timestamptz,
  last_confirmed_at timestamptz,
  last_suggested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.academic_stage_state enable row level security;
drop policy if exists "academic_stage_state own only" on public.academic_stage_state;
create policy "academic_stage_state own only" on public.academic_stage_state for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.academic_stage_state to authenticated;
grant all on public.academic_stage_state to service_role;

create table if not exists public.academic_stage_events (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  from_stage text, to_stage text, trigger_reason text,
  created_at timestamptz not null default now()
);
alter table public.academic_stage_events enable row level security;
drop policy if exists "academic_stage_events own only" on public.academic_stage_events;
create policy "academic_stage_events own only" on public.academic_stage_events for select using (auth.uid() = user_id);
grant select on public.academic_stage_events to authenticated;
grant all on public.academic_stage_events to service_role;
