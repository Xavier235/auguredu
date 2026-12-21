-- DM-peer scoped profile read (21 Dec 2026, Debola chose: "Show their
-- name + online in DM").
--
-- Problem: profiles are readable only by their owner or when the student
-- is discoverable in People (study_profiles.discoverable). So a signed-in
-- student chatting with someone who is NOT discoverable saw only the
-- fallback "Campus student" with no presence, even though they already
-- have a direct message with that person.
--
-- Fix: a least-exposure view, dm_peer_profiles, that returns ONLY the
-- header columns (id, display_name, username, avatar_url, last_seen_at)
-- and ONLY for rows where the caller (auth.uid()) already has a
-- direct_messages row with that profile, in either direction. The view
-- runs as its owner (default security_invoker = false), so the
-- owner-or-discoverable style RLS on profiles does not hide the DM-peer
-- row again; security_barrier = true stops caller-supplied predicates
-- from being pushed down and leaking other rows (same pattern as
-- notes_market_public, 20261221120000).
--
-- Deliberately NOT done: no widened profiles SELECT policy. Widening the
-- base table policy would also expose non-discoverable people through
-- People search / @username lookup, which Debola explicitly kept private.
-- People list and search are unchanged. Group chats are unchanged.
--
-- Fresh-replay safe: profiles.last_seen_at already exists from
-- 20261221150000, but add it here too so this file stands alone.

alter table public.profiles
  add column if not exists last_seen_at timestamptz;

grant select (last_seen_at) on public.profiles to authenticated;

comment on column public.profiles.last_seen_at is
  'Presence heartbeat: stamped by the signed-in client on sign-in, every 60s while signed in, and on focus; NULL on sign-out. Read via profiles RLS (owner/discoverable) or the dm_peer_profiles view (existing DM pair only).';

create or replace view public.dm_peer_profiles
with (security_barrier = true) as
select
  p.id,
  p.display_name,
  p.username,
  p.avatar_url,
  p.last_seen_at
from public.profiles p
where exists (
  select 1
  from public.direct_messages d
  where (d.sender_id = auth.uid() and d.recipient_id = p.id)
     or (d.recipient_id = auth.uid() and d.sender_id = p.id)
);

comment on view public.dm_peer_profiles is
  'DM-peer header profile: a signed-in caller can read name/username/avatar/last_seen_at ONLY for people they already have a direct_messages row with. Safe columns only; no email or private columns. People/search unchanged.';

revoke all on public.dm_peer_profiles from public, anon;
grant select on public.dm_peer_profiles to authenticated;
-- Supabase default privileges hand every privilege to authenticated on
-- new public objects, so narrow that back to read-only explicitly
-- (verified live 21 Dec: acl went from arwdDxtm to rm for authenticated).
revoke insert, update, delete, truncate, references, trigger
  on public.dm_peer_profiles from authenticated;
