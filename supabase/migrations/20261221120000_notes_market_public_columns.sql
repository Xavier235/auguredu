-- Notes Market column-level fix (21 Dec 2026): approved notes no longer expose
-- private columns (seller_id, attachment_path, review internals, hashes) to
-- direct database reads. Public board reads notes_market_public (safe columns
-- only, approved rows); a signed-in seller reads their OWN full rows (incl.
-- pending/rejected) via notes_market_mine. Table SELECT is revoked from anon
-- and narrowed for authenticated to the safe columns only (still enough for
-- insert-returning in the app). Idempotent -- safe to run more than once.

-- Live table was missing exam_board/cover_url (repo migrations
-- 20261210130000 / 20261210120000 had not been applied live), so add them
-- first; the app already reads and writes these columns.
alter table public.notes_market_listings
  add column if not exists exam_board text not null default 'university';
alter table public.notes_market_listings
  add column if not exists cover_url text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'notes_market_listings_exam_board_check'
  ) then
    alter table public.notes_market_listings
      add constraint notes_market_listings_exam_board_check
      check (exam_board in ('university', 'jamb', 'waec', 'neco'));
  end if;
end $$;

create index if not exists notes_market_listings_exam_board_idx
  on public.notes_market_listings (exam_board);

update public.notes_market_listings
set exam_board = 'university'
where exam_board is null
   or exam_board not in ('university', 'jamb', 'waec', 'neco');

-- Correct existing demo/seed rows inserted before exam_board existed.
update public.notes_market_listings
set exam_board = 'jamb'
where exam_board = 'university'
  and (course_code like 'JAMB/%' or title like 'JAMB %');

update public.notes_market_listings
set exam_board = 'waec'
where exam_board = 'university'
  and (course_code like 'WAEC/%' or title like 'WAEC %');

update public.notes_market_listings
set exam_board = 'neco'
where exam_board = 'university'
  and (course_code like 'NECO/%' or title like 'NECO %');

create or replace view public.notes_market_public
with (security_barrier = true) as
select
  l.id,
  l.seller_name,
  l.title,
  l.course_code,
  l.subject,
  l.exam_board,
  l.description,
  l.content,
  l.price_naira,
  l.verified,
  l.created_at,
  l.cover_url,
  l.review_status,
  coalesce(l.seller_id = auth.uid(), false) as is_own,
  coalesce(p.is_verified_student, false) as seller_verified_student,
  (coalesce(p.subscription_tier, 'free') <> 'free'
    and (p.subscription_expires_at is null or p.subscription_expires_at > now())) as seller_is_premium
from public.notes_market_listings l
left join public.profiles p on p.id = l.seller_id
where l.review_status = 'approved';

create or replace view public.notes_market_mine
with (security_barrier = true) as
select
  id, seller_id, seller_name, title, course_code, subject, exam_board,
  description, content, price_naira, verified, verified_by, created_at,
  cover_url, review_status, review_note, review_method, ai_model,
  reviewed_by, reviewed_at, attachment_path, attachment_name,
  content_hash, file_hash
from public.notes_market_listings
where seller_id = auth.uid();

revoke all on public.notes_market_public from public;
grant select on public.notes_market_public to anon, authenticated;

revoke all on public.notes_market_mine from public, anon;
grant select on public.notes_market_mine to authenticated;

revoke select on public.notes_market_listings from anon, authenticated;
grant select (
  id, seller_name, title, course_code, subject, exam_board, description,
  content, price_naira, verified, created_at, cover_url, review_status
) on public.notes_market_listings to authenticated;
grant insert, update, delete on public.notes_market_listings to authenticated;
