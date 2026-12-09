-- Read receipts for Campus DMs + groups, plus block/report tables for profile settings.
-- DMs use existing direct_messages.read_at (marked when the chat is opened). Groups use study_group_reads.

ALTER TABLE IF EXISTS public.direct_messages ADD COLUMN IF NOT EXISTS read_at timestamptz;
GRANT UPDATE (read_at) ON public.direct_messages TO authenticated;
GRANT SELECT ON public.direct_messages TO authenticated;
GRANT ALL ON public.direct_messages TO service_role;

CREATE TABLE IF NOT EXISTS public.study_group_reads (
  group_id uuid NOT NULL REFERENCES public.study_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

ALTER TABLE public.study_group_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "group reads visible to members" ON public.study_group_reads;
CREATE POLICY "group reads visible to members" ON public.study_group_reads
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.study_group_members m WHERE m.group_id = study_group_reads.group_id AND m.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "members can write own group read" ON public.study_group_reads;
CREATE POLICY "members can write own group read" ON public.study_group_reads
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "members can update own group read" ON public.study_group_reads;
CREATE POLICY "members can update own group read" ON public.study_group_reads
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE ON public.study_group_reads TO authenticated;
GRANT ALL ON public.study_group_reads TO service_role;

-- Optional block + report tables (code also falls back to localStorage if these are missing).
CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own blocks" ON public.user_blocks;
CREATE POLICY "own blocks" ON public.user_blocks FOR ALL TO authenticated USING (blocker_id = auth.uid()) WITH CHECK (blocker_id = auth.uid());
GRANT SELECT, INSERT, DELETE ON public.user_blocks TO authenticated;

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_group_id uuid REFERENCES public.study_groups(id) ON DELETE CASCADE,
  reason text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own reports" ON public.reports;
CREATE POLICY "own reports" ON public.reports FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid());
DROP POLICY IF EXISTS "own reports read" ON public.reports;
CREATE POLICY "own reports read" ON public.reports FOR SELECT TO authenticated USING (reporter_id = auth.uid());
GRANT INSERT, SELECT ON public.reports TO authenticated;
