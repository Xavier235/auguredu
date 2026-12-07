-- Campus chat notifications: new group/DM messages create notification rows,
-- which drive the in-app bell (realtime) and real push (5-min cron backfill).

CREATE OR REPLACE FUNCTION public.notify_group_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_name text;
  v_member record;
BEGIN
  SELECT name INTO v_group_name FROM public.study_groups WHERE id = NEW.group_id;
  FOR v_member IN
    SELECT user_id FROM public.study_group_members WHERE group_id = NEW.group_id AND user_id <> NEW.user_id
  LOOP
    INSERT INTO public.notifications (user_id, kind, title, body, href)
    VALUES (
      v_member.user_id,
      'chat',
      COALESCE(v_group_name, 'Study group'),
      COALESCE(NEW.sender_name, 'Someone') || ': ' || left(NEW.body, 120),
      '/campus'
    );
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS study_group_messages_notify ON public.study_group_messages;
CREATE TRIGGER study_group_messages_notify
  AFTER INSERT ON public.study_group_messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_group_message();

CREATE OR REPLACE FUNCTION public.notify_direct_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, kind, title, body, href)
  VALUES (
    NEW.recipient_id,
    'chat',
    COALESCE(NULLIF(NEW.sender_name, ''), 'New message'),
    left(NEW.body, 120),
    '/campus'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS direct_messages_notify ON public.direct_messages;
CREATE TRIGGER direct_messages_notify
  AFTER INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_direct_message();
