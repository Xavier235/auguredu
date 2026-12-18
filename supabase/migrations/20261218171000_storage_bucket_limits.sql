-- Section 27 security audit (18 Dec 2026): storage bucket size/type limits.
-- The app already validates files in the browser, but a signed-in user could
-- bypass those checks with direct Storage API calls into their own folder.
-- These bucket limits match the existing client caps exactly:
--   avatars          4 MB, images          (profile.tsx)
--   receipts         10 MB, PNG/JPG/WEBP/HEIC/HEIF/PDF (upgrade.tsx allowlist)
--   chat-uploads     20 MB, PDF/images     (chat.tsx premium cap; free cap is 5 MB in app)
--   campus-images    10 MB, images         (campus DM/group pictures)
--   note-attachments 10 MB, PDF/images     (notes-market.tsx onPickFile)
-- UPDATE matches 0 rows if a bucket id is absent, so this is a no-op for any
-- bucket that does not exist yet. Run whole file in Supabase SQL Editor.

update storage.buckets
   set file_size_limit = 4194304,
       allowed_mime_types = array['image/*']
 where id = 'avatars';

update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
 where id = 'receipts';

update storage.buckets
   set file_size_limit = 20971520,
       allowed_mime_types = array['application/pdf', 'image/*']
 where id = 'chat-uploads';

update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/*']
 where id = 'campus-images';

update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['application/pdf', 'image/*']
 where id = 'note-attachments';
