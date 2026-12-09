-- Fix: "permission denied for table profiles" when saving @username on /profile.
--
-- Root cause: migration 20261102011500 revoked UPDATE on public.profiles
-- from authenticated and re-granted it column-by-column:
--   GRANT UPDATE (display_name, avatar_url, school, level, bio, updated_at)
-- The username column was added later (20261208020000_usernames.sql) but that
-- migration never added GRANT UPDATE (username). Every profile save that
-- includes username (supabase.from("profiles").upsert(payload)) therefore
-- failed with a column-level permission error, even though the RLS policy
-- "Users can update own profile" (auth.uid() = id) is correct.
--
-- Also re-assert UPDATE (id), needed for INSERT ... ON CONFLICT DO UPDATE
-- (upsert) — originally added in 20261208030000_pfp_membercount.sql.
--
-- Safe: these only extend column privileges for authenticated users; RLS
-- still enforces auth.uid() = id, so users can only touch their own row.
-- Subscription columns (subscription_tier, etc.) stay locked out, and the
-- Creator role is still hard-set client/server-side — no role column to
-- grant, and anon gets nothing.

GRANT UPDATE (username, id) ON public.profiles TO authenticated;

-- Ensure every signed-in user can see discoverable members for Campus
-- @username search (select already covered by the 20261208 policy, but
-- re-assert so a fresh project gets it too). Idempotent: if the policy
-- already exists this is a no-op error on duplicate — guard with DO block.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'Discoverable profiles are viewable by authenticated users'
  ) THEN
    CREATE POLICY "Discoverable profiles are viewable by authenticated users"
      ON public.profiles FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
            FROM public.study_profiles sp
           WHERE sp.user_id = public.profiles.id
             AND sp.discoverable = true
        )
      );
  END IF;
END $$;
