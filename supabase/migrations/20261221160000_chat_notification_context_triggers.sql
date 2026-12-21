-- Chat notifications with context + deep links, created by DB triggers.
-- 21 Dec 2026 live proof: the live triggers were still the original
-- 20261208010000 shape (plain sender title, href='/campus', body can be
-- blank, no self-DM guard); the later repo revisions never landed live.
-- The app-side inserts added the same day silently failed RLS
-- (notifications INSERT policy: auth.uid() = user_id), so only these
-- trigger rows existed and tapping a card landed on /campus.
-- This migration makes the triggers the single creator with the same
-- semantics as src/lib/chat-notifications.ts builders:
--   DM:    title "New message from <sender>", body = real text (120)
--          or "Sent a photo[: filename]", href /campus/chat/dm-<sender>
--   Group: title "New message in <group>" / "New group message",
--          body "<sender>: <preview>", href /campus/chat/group-<id>
-- Self-DMs create no notification. Study-room notes post into
-- study_group_messages, so the group trigger covers them too.

CREATE OR REPLACE FUNCTION public.notify_direct_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender text;
  v_body text;
  v_file text;
BEGIN
  IF NEW.sender_id = NEW.recipient_id THEN
    RETURN NEW;
  END IF;
  v_sender := COALESCE(NULLIF(trim(NEW.sender_name), ''), 'A student');
  IF NULLIF(trim(NEW.body), '') IS NOT NULL THEN
    v_body := left(NEW.body, 120);
  ELSIF NULLIF(COALESCE(NEW.image_url, ''), '') IS NOT NULL THEN
    v_file := NULLIF(split_part(split_part(NEW.image_url, '?', 1), '/', -1), '');
    v_body := CASE WHEN v_file IS NULL THEN 'Sent a photo' ELSE 'Sent a photo: ' || v_file END;
  ELSE
    v_body := 'New message';
  END IF;
  INSERT INTO public.notifications (user_id, kind, title, body, href)
  VALUES (
    NEW.recipient_id,
    'chat',
    'New message from ' || v_sender,
    v_body,
    '/campus/chat/dm-' || NEW.sender_id::text
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS direct_messages_notify ON public.direct_messages;
CREATE TRIGGER direct_messages_notify
  AFTER INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_direct_message();

CREATE OR REPLACE FUNCTION public.notify_group_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_name text;
  v_member record;
  v_sender text;
  v_preview text;
  v_file text;
BEGIN
  SELECT name INTO v_group_name FROM public.study_groups WHERE id = NEW.group_id;
  v_sender := COALESCE(NULLIF(trim(NEW.sender_name), ''), 'A student');
  IF NULLIF(trim(NEW.body), '') IS NOT NULL THEN
    v_preview := left(NEW.body, 120);
  ELSIF NULLIF(COALESCE(NEW.image_url, ''), '') IS NOT NULL THEN
    v_file := NULLIF(split_part(split_part(NEW.image_url, '?', 1), '/', -1), '');
    v_preview := CASE WHEN v_file IS NULL THEN 'Sent a photo' ELSE 'Sent a photo: ' || v_file END;
  ELSE
    v_preview := 'New message';
  END IF;
  FOR v_member IN
    SELECT user_id FROM public.study_group_members WHERE group_id = NEW.group_id AND user_id <> NEW.user_id
  LOOP
    INSERT INTO public.notifications (user_id, kind, title, body, href)
    VALUES (
      v_member.user_id,
      'chat',
      CASE WHEN NULLIF(trim(COALESCE(v_group_name, '')), '') IS NOT NULL
        THEN 'New message in ' || trim(v_group_name)
        ELSE 'New group message' END,
      v_sender || ': ' || v_preview,
      '/campus/chat/group-' || NEW.group_id::text
    );
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS study_group_messages_notify ON public.study_group_messages;
CREATE TRIGGER study_group_messages_notify
  AFTER INSERT ON public.study_group_messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_group_message();
