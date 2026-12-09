-- Fix: allow self-DM ("Text yourself" / notes to self) on direct_messages.
-- Previous INSERT policy blocked sender_id = recipient_id ("sender_id <> recipient_id"),
-- so sending to yourself failed with: new row violates row-level security policy.

DROP POLICY IF EXISTS "Users can send messages as themselves" ON public.direct_messages;

CREATE POLICY "Users can send messages as themselves"
ON public.direct_messages FOR INSERT TO authenticated
WITH CHECK (auth.uid() = sender_id);

GRANT SELECT, INSERT, UPDATE ON public.direct_messages TO authenticated;
GRANT ALL ON public.direct_messages TO service_role;

-- Self-DMs should not create a notification to yourself.
CREATE OR REPLACE FUNCTION public.notify_direct_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.sender_id = NEW.recipient_id THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.notifications (user_id, kind, title, body, href)
  VALUES (
    NEW.recipient_id,
    'chat',
    COALESCE(NULLIF(NEW.sender_name, ''), 'New message'),
    left(NEW.body, 120),
    '/campus/chat/dm-' || NEW.sender_id
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS direct_messages_notify ON public.direct_messages;
CREATE TRIGGER direct_messages_notify
  AFTER INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_direct_message();
