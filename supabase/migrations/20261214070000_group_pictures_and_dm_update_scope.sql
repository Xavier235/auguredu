-- Persist study-group pictures used by the Campus chat header.
ALTER TABLE public.study_groups
  ADD COLUMN IF NOT EXISTS picture_url text;

-- Keep Campus DM updates limited to read receipts. Earlier table-level UPDATE
-- grants also allowed recipients to modify other columns on received messages.
REVOKE UPDATE ON TABLE public.direct_messages FROM anon, authenticated;
REVOKE UPDATE (image_url) ON TABLE public.direct_messages FROM anon, authenticated;
GRANT UPDATE (read_at) ON TABLE public.direct_messages TO authenticated;
