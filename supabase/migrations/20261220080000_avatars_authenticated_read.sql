-- Profile pictures must load for other signed-in users (chat headers, campus
-- member lists). The avatars bucket is private and its only read policy was
-- "Users read own avatars" (owner folder only), so a bucket-path avatar could
-- only be signed/read by its owner; everyone else saw initials instead of the
-- picture. This adds an authenticated-only read: any signed-in user can read
-- (sign) avatar images, guests still cannot. Upload/update/delete stay
-- owner-folder only. Safe to re-run.

drop policy if exists "Authenticated users read avatars" on storage.objects;

create policy "Authenticated users read avatars"
on storage.objects for select to authenticated
using (bucket_id = 'avatars');
