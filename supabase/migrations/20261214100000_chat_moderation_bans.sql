-- Chat moderation strikes and bans for Augur chats (Augur AI, Professor,
-- Campus DMs and study-group chats).
--
-- One row per proven 18+ offence. The strike_number drives the ban ladder:
--   1st offence -> banned_until = +7 days (a week)
--   2nd offence -> banned_until = +30 days (a month)
--   3rd offence -> permanent = true, banned_until stays null
--
-- Writes happen only from server code with the service-role key (which
-- bypasses RLS). Signed-in users may read only their own rows so the app
-- can show their current ban state; clients cannot insert, update or
-- delete events.
CREATE TABLE IF NOT EXISTS public.chat_moderation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  source text NOT NULL DEFAULT 'direct',
  category text NOT NULL,
  action text NOT NULL,
  strike_number integer NOT NULL DEFAULT 1,
  banned_until timestamptz,
  permanent boolean NOT NULL DEFAULT false,
  excerpt text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_moderation_events_user_created_idx
  ON public.chat_moderation_events (user_id, created_at);

ALTER TABLE public.chat_moderation_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read their own moderation events"
  ON public.chat_moderation_events;
CREATE POLICY "Users can read their own moderation events"
  ON public.chat_moderation_events
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT ON TABLE public.chat_moderation_events TO authenticated;
