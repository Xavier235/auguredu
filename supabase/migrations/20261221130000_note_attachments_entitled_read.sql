-- Let a student who has actually bought a note read that note's attached
-- file. (The optional group-share columns are not live yet, so entitlement
-- here is the paid buyer; group-shared storage reads can extend this once
-- those columns land.) Before this, the private bucket only allowed the
-- seller to read their own folder, so an entitled buyer's signed-URL download
-- always failed and the app fell back to a text-only copy.
--
-- The helper is SECURITY DEFINER because authenticated may no longer SELECT
-- notes_market_listings.attachment_path directly (20261221120000 column fix);
-- the function only answers yes/no for the signed-in user and exposes no rows.

create or replace function public.note_attachment_entitled(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.notes_market_listings l
    join public.notes_market_purchases p
      on p.listing_id = l.id
    where l.attachment_path = p_name
      and p.status = 'paid'
      and auth.uid() is not null
      and p.buyer_id = auth.uid()
  );
$$;

revoke all on function public.note_attachment_entitled(text) from public;
grant execute on function public.note_attachment_entitled(text) to authenticated;

drop policy if exists "note attachments entitled read" on storage.objects;
create policy "note attachments entitled read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'note-attachments'
    and public.note_attachment_entitled(name)
  );
