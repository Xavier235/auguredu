-- Fix pfp upsert + restore study_groups.member_count
-- 1) profiles upsert (INSERT ... ON CONFLICT DO UPDATE) needs UPDATE privilege on id
--    column, which migration 20261102011500 withheld (column-level grants only).
--    RLS "Users can update own profile" (auth.uid() = id) still prevents hijack.
GRANT UPDATE (id) ON public.profiles TO authenticated;

-- 2) study_groups.member_count is read by campus.tsx + types.ts but never created.
ALTER TABLE public.study_groups
  ADD COLUMN IF NOT EXISTS member_count integer NOT NULL DEFAULT 0;

-- Backfill from current membership rows.
UPDATE public.study_groups g
SET member_count = COALESCE((
  SELECT COUNT(*)::integer FROM public.study_group_members m WHERE m.group_id = g.id
), 0);

-- Keep in sync on membership changes.
CREATE OR REPLACE FUNCTION public.sync_study_group_member_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.study_groups SET member_count = member_count + 1 WHERE id = NEW.group_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.study_groups SET member_count = GREATEST(member_count - 1, 0) WHERE id = OLD.group_id;
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' AND NEW.group_id IS DISTINCT FROM OLD.group_id THEN
    UPDATE public.study_groups SET member_count = GREATEST(member_count - 1, 0) WHERE id = OLD.group_id;
    UPDATE public.study_groups SET member_count = member_count + 1 WHERE id = NEW.group_id;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS study_group_members_sync_count ON public.study_group_members;
CREATE TRIGGER study_group_members_sync_count
  AFTER INSERT OR DELETE OR UPDATE OF group_id ON public.study_group_members
  FOR EACH ROW EXECUTE FUNCTION public.sync_study_group_member_count();
