-- Pictures in Campus DMs + groups: image_url columns + campus-images bucket.
-- Intro: allow self-DM is handled by 20261209120000 (run that first).

-- 1) image_url on both message tables
ALTER TABLE public.direct_messages ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE public.study_group_messages ADD COLUMN IF NOT EXISTS image_url text;

-- 2) Column-level grants (table-level grants already exist; these make the
--    intent explicit and survive per-column revokes).
GRANT INSERT (image_url), UPDATE (image_url) ON public.direct_messages TO authenticated;
GRANT INSERT (image_url), UPDATE (image_url) ON public.study_group_messages TO authenticated;
GRANT SELECT ON public.direct_messages TO authenticated;
GRANT SELECT ON public.study_group_messages TO authenticated;

-- 3) campus-images public bucket (upload = own folder only, read = public so
--    <img src="publicUrl"> just works for the DM peer / group members).
INSERT INTO storage.buckets (id, name, public)
VALUES ('campus-images', 'campus-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "campus-images public read" ON storage.objects;
DROP POLICY IF EXISTS "campus-images upload own" ON storage.objects;
DROP POLICY IF EXISTS "campus-images update own" ON storage.objects;
DROP POLICY IF EXISTS "campus-images delete own" ON storage.objects;

CREATE POLICY "campus-images public read"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'campus-images');

CREATE POLICY "campus-images upload own"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'campus-images' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "campus-images update own"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'campus-images' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "campus-images delete own"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'campus-images' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 4) Notifications for image-only DMs: body empty -> show "[Photo]".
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
    CASE WHEN NULLIF(trim(NEW.body), '') IS NULL THEN '[Photo]' ELSE left(NEW.body, 120) END,
    '/campus/chat/dm-' || NEW.sender_id::text
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS direct_messages_notify ON public.direct_messages;
CREATE TRIGGER direct_messages_notify
  AFTER INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_direct_message();
