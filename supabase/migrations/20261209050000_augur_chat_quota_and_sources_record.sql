-- RECORD ONLY — code works WITHOUT applying this file (resilient fallback in
-- src/lib/chat.functions.ts). Apply with `supabase db push` when convenient.
--
-- 1) consume_server_quota: free Study Buddy chat cap 30 -> 20 to match the
--    code (FREE_CHAT_LIMIT = 20). `lecturer` stays at 5 for backward
--    compatibility; the code no longer calls it (Professor is premium-gated
--    via profiles.subscription_tier and unlimited for paid users).
-- 2) chat_messages_v2.sources: OPTIONAL future column for persisting web
--    hits. The code does NOT read or write it (the live DB has no such column
--    and PostgREST throws "Could not find the 'sources' column"). Web hits
--    travel transiently in the send/ask return value instead. Safe to apply.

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

-- Optional future column (code does not depend on it):
ALTER TABLE public.chat_messages_v2 ADD COLUMN IF NOT EXISTS sources jsonb NOT NULL DEFAULT '[]'::jsonb;
COMMENT ON COLUMN public.chat_messages_v2.sources IS 'Live web results Augur used to answer an assistant message, as [{title, snippet, url}]';
