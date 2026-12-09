-- Premium Toolbox paywall quota + usage log (AugurEdu)
-- RECORD ONLY — code works WITHOUT applying this file (graceful fallback in
-- src/lib/academics.functions.ts). The 6 Premium Toolbox tools are gated by
-- profiles.subscription_tier on the server BEFORE any model call:
--   assignment, rescue, semester_plan, snap  -> any paid tier (pro | lecturer)
--   exam_plan, theory_mark                  -> lecturer tier only (Professor)
-- Free users get 0 allowance (limit 0) for all 6 — same pattern as
-- `lecturer` (0) in 20261209050000. Premium access is a product privilege
-- only and NEVER grants admin (admin is owner-only, see admin.functions.ts).
--
-- Apply by pasting the whole file into Supabase → SQL Editor → Run.
-- Idempotent: safe to run more than once.

-- 1) Quota RPC: add the 6 toolbox features, keep existing limits unchanged.
CREATE OR REPLACE FUNCTION public.consume_server_quota(
  _user_id uuid,
  _feature text,
  _limit integer
)
RETURNS TABLE(allowed boolean, new_count integer, day_limit integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  expected int;
  today date := (now() AT TIME ZONE 'utc')::date;
  cur int;
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'A user id is required';
  END IF;

  expected := CASE _feature
    WHEN 'chat' THEN 20
    WHEN 'flashcards' THEN 5
    WHEN 'lecturer' THEN 5
    WHEN 'explain' THEN 3
    WHEN 'assignment' THEN 0
    WHEN 'rescue' THEN 0
    WHEN 'semester_plan' THEN 0
    WHEN 'exam_plan' THEN 0
    WHEN 'theory_mark' THEN 0
    WHEN 'snap' THEN 0
    ELSE NULL
  END;

  IF expected IS NULL OR _limit IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Unknown quota feature or wrong limit';
  END IF;

  INSERT INTO public.usage_counters (user_id, feature, day, count)
  VALUES (_user_id, _feature, today, 0)
  ON CONFLICT (user_id, feature, day) DO NOTHING;

  SELECT count INTO cur
    FROM public.usage_counters
   WHERE user_id = _user_id AND feature = _feature AND day = today
   FOR UPDATE;

  IF cur >= _limit THEN
    RETURN QUERY SELECT false, cur, _limit;
    RETURN;
  END IF;

  UPDATE public.usage_counters
     SET count = count + 1, updated_at = now()
   WHERE user_id = _user_id AND feature = _feature AND day = today
  RETURNING count INTO cur;

  RETURN QUERY SELECT true, cur, _limit;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_server_quota(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_server_quota(uuid, text, integer) TO service_role;

-- 2) Optional usage log for the 6 toolbox tools (code logs best-effort;
--    missing table never breaks a tool).
CREATE TABLE IF NOT EXISTS public.premium_tool_usage (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  tool text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.premium_tool_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own toolbox usage" ON public.premium_tool_usage;
CREATE POLICY "Users see own toolbox usage" ON public.premium_tool_usage
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can log own toolbox usage" ON public.premium_tool_usage;
CREATE POLICY "Users can log own toolbox usage" ON public.premium_tool_usage
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON public.premium_tool_usage FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.premium_tool_usage TO authenticated;

COMMENT ON TABLE public.premium_tool_usage IS 'Best-effort log of Premium Toolbox tool runs (assignment, rescue, semester_plan, exam_plan, theory_mark, snap). Server tier gate is the real paywall; this table is analytics only.';
