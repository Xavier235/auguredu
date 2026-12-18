-- Section 27 security audit (18 Dec 2026): notes-market listing guards.
-- Run whole file in Supabase SQL Editor. Idempotent.
--
-- Recheck note: the original "lecturers verify" UPDATE policy from
-- 20261209170000_notes_market.sql was dropped by 20261210160000 (AI review),
-- whose current policies only let sellers edit their own pending/rejected
-- notes. Two gaps remain at the column level, closed below:
--
-- 1) Non-seller freeze: if a broad update policy is ever restored, a
--    non-seller must only be able to touch the review fields (verified,
--    verified_by, review_status, review_note, reviewed_by, reviewed_at).
--    Every other column is frozen back to its old value for non-sellers.
--    Sellers editing their own listing, the service role, and owner SQL
--    (auth.uid() is null) are unaffected.
--
-- 2) Verified-badge guard: seller policies do not restrict the verified /
--    verified_by columns, so a seller could set their own "Verified" badge
--    with a direct API call. From now on only the service role / owner SQL
--    may set those two columns: client inserts start unverified and client
--    updates cannot change them. (The in-app lecturer "verify" button already
--    falls back to device-local saving because shared updates need a server
--    path; restoring shared lecturer verify later should go through a
--    server function using the service role.)

create or replace function public.guard_listing_non_seller_update()
returns trigger
language plpgsql
security definer
as $$
begin
  if auth.uid() is null then
    return NEW;
  end if;
  if auth.uid() = OLD.seller_id then
    return NEW;
  end if;
  NEW.id := OLD.id;
  NEW.seller_id := OLD.seller_id;
  NEW.seller_name := OLD.seller_name;
  NEW.title := OLD.title;
  NEW.course_code := OLD.course_code;
  NEW.subject := OLD.subject;
  NEW.description := OLD.description;
  NEW.content := OLD.content;
  NEW.price_naira := OLD.price_naira;
  NEW.created_at := OLD.created_at;
  NEW.cover_url := OLD.cover_url;
  NEW.exam_board := OLD.exam_board;
  NEW.review_method := OLD.review_method;
  NEW.ai_model := OLD.ai_model;
  NEW.attachment_path := OLD.attachment_path;
  NEW.attachment_name := OLD.attachment_name;
  NEW.content_hash := OLD.content_hash;
  NEW.file_hash := OLD.file_hash;
  return NEW;
end;
$$;

drop trigger if exists trg_guard_listing_non_seller_update on public.notes_market_listings;
create trigger trg_guard_listing_non_seller_update
  before update on public.notes_market_listings
  for each row execute function public.guard_listing_non_seller_update();

create or replace function public.notes_market_guard_verified()
returns trigger
language plpgsql
security definer
as $$
begin
  if current_setting('role', true) in ('service_role', 'postgres') then
    return NEW;
  end if;
  if TG_OP = 'INSERT' then
    NEW.verified := false;
    NEW.verified_by := null;
    return NEW;
  end if;
  NEW.verified := OLD.verified;
  NEW.verified_by := OLD.verified_by;
  return NEW;
end;
$$;

drop trigger if exists notes_market_guard_verified_trg on public.notes_market_listings;
create trigger notes_market_guard_verified_trg
  before insert or update of verified, verified_by on public.notes_market_listings
  for each row execute function public.notes_market_guard_verified();
