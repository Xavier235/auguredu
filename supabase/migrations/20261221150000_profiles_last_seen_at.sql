-- Truthful campus presence (21 Dec 2026, Debola: "be able to tell when
-- someone is online or not").
--
-- profiles.last_seen_at is a heartbeat timestamp: the signed-in client
-- stamps its own row on sign-in and then once a minute while signed in
-- (see src/hooks/use-auth.tsx + src/lib/presence.ts). Sign-out stamps
-- NULL so a person reads as not active straight away. Everyone else's
-- row is only ever read through the existing select policies
-- (owner, plus discoverable profiles for authenticated users) — this
-- migration widens no visibility: RLS still enforces auth.uid() = id
-- for updates, and the column grants below only name the new column.
--
-- A reader derives "Active now" when last_seen_at is within
-- PRESENCE_ACTIVE_WINDOW_MS (3 minutes); anything older, NULL, or
-- unparseable is "Not active now". No precise last-seen time is shown.

alter table public.profiles
  add column if not exists last_seen_at timestamptz;

comment on column public.profiles.last_seen_at is
  'Presence heartbeat: stamped by the owner client while signed in; NULL after sign-out. Derived to Active now / Not active now in src/lib/presence.ts.';

-- Column privileges for the heartbeat write + presence read. Table-level
-- grants already in place keep working; these only cover the new column
-- on a fresh project replay. safe: authenticated UPDATE is still gated
-- by the "Users can update own profile" RLS policy (auth.uid() = id).
grant select (last_seen_at) on public.profiles to authenticated;
grant update (last_seen_at) on public.profiles to authenticated;
