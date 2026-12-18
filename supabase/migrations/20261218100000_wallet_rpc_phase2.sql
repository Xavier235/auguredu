-- Phase 2 wallet security (step 1 of 2): server-side wallet RPCs.
-- Run this file FIRST in Supabase SQL Editor, deploy the matching app code,
-- verify the live site, and only then run 20261218101000_wallet_revoke_direct_writes.sql.
-- This file does NOT revoke any existing grants, so the current live app keeps
-- working while it is applied. Idempotent — safe to run more than once.
--
-- After phase 2 the browser can no longer write user_wallets or insert
-- wallet_transactions directly:
--   ensure_my_wallet()              wallet creation + starter/monthly points grants, amounts recomputed server-side
--   spend_my_points()               own-points debit (e.g. Course Access), atomic with its ledger row
--   purchase_note_with_points()     buyer debit + seller credit + purchase row, atomically
--   reopen_group_with_points()      100-pt reopen debit + seller credit, atomically
--   credit_points_purchase()        SERVICE ROLE ONLY, called after Paystack verification
--   credit_verified_note_sale()     SERVICE ROLE ONLY, called after Paystack verification / webhook

-- ---- 1) Wallet creation + points grants, recomputed from the profile tier ----
create or replace function public.ensure_my_wallet()
returns table (user_id uuid, naira_balance int, pending_naira int, points_balance int, granted_points int, grant_kind text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_prof record;
  v_prof_json jsonb;
  v_tier text;
  v_expires timestamptz;
  v_premium boolean;
  v_lecturer boolean;
  v_starter int;
  v_created int;
  v_wallet record;
  v_granted int := 0;
  v_grant_kind text := '';
  v_last_grant timestamptz;
begin
  if v_uid is null then
    raise exception 'Blocked: sign in required.';
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  v_prof_json := case when found then to_jsonb(v_prof) else '{}'::jsonb end;
  v_tier := lower(coalesce(v_prof_json ->> 'subscription_tier', 'free'));
  v_expires := nullif(v_prof_json ->> 'subscription_expires_at', '')::timestamptz;
  v_premium := v_tier is distinct from 'free' and v_tier is distinct from '' and (v_expires is null or v_expires > now());
  v_lecturer := v_premium and v_tier like '%lecturer%';

  v_starter := case
    when v_lecturer then 2500
    when v_premium then 1500
    else 2000 end;

  insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
  values (v_uid, 0, 0, v_starter)
  on conflict (user_id) do nothing;
  get diagnostics v_created = row_count;
  if v_created > 0 and v_starter > 0 then
    insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, reference)
    values (v_uid, 'points_grant', 0, v_starter, 'starter_grant');
    v_granted := v_starter;
    v_grant_kind := 'starter_grant';
  end if;

  select * into v_wallet from public.user_wallets where user_wallets.user_id = v_uid for update;

  -- Premium monthly grant: top a zero balance back up to the monthly amount,
  -- at most once per calendar month (ledger-checked, so spending down to
  -- exactly zero cannot mint a second grant in the same month).
  if v_premium and v_granted = 0 and v_wallet.points_balance = 0
     and not exists (select 1 from public.wallet_transactions
                      where wallet_transactions.user_id = v_uid and kind = 'points_grant'
                        and reference = 'premium_monthly_grant'
                        and created_at >= date_trunc('month', now())) then
    v_granted := case when v_lecturer then 2500 else 1500 end;
    update public.user_wallets set points_balance = v_granted, updated_at = now()
     where user_wallets.user_id = v_uid;
    insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, reference)
    values (v_uid, 'points_grant', 0, v_granted, 'premium_monthly_grant');
    v_grant_kind := 'premium_monthly_grant';
    select * into v_wallet from public.user_wallets where user_wallets.user_id = v_uid;
  end if;

  -- Free monthly stipend: +300 pts when the last points grant was 30+ days ago
  -- (or none is recorded yet for a legacy wallet).
  if not v_premium and v_granted = 0 then
    select max(wallet_transactions.created_at) into v_last_grant
      from public.wallet_transactions
     where wallet_transactions.user_id = v_uid and kind = 'points_grant';
    if v_last_grant is null or v_last_grant < now() - interval '30 days' then
      v_granted := 300;
      update public.user_wallets
         set points_balance = points_balance + v_granted, updated_at = now()
       where user_wallets.user_id = v_uid;
      insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, reference)
      values (v_uid, 'points_grant', 0, v_granted, 'free_monthly_stipend');
      v_grant_kind := 'free_monthly_stipend';
      select * into v_wallet from public.user_wallets where user_wallets.user_id = v_uid;
    end if;
  end if;

  return query select v_wallet.user_id, v_wallet.naira_balance, v_wallet.pending_naira,
                      v_wallet.points_balance, v_granted, v_grant_kind;
end; $$;
revoke all on function public.ensure_my_wallet() from public, anon;
grant execute on function public.ensure_my_wallet() to authenticated;

-- ---- 2) Own-points debit (Course Access and other points-only spends) ----
create or replace function public.spend_my_points(
  p_points int, p_kind text, p_amount_naira int default null,
  p_listing_id uuid default null, p_reference text default null,
  p_idempotency_key text default null
)
returns table (points_balance int, charged_points int, already_processed boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_wallet record;
  v_ref text;
  v_existing int;
begin
  if v_uid is null then
    raise exception 'Blocked: sign in required.';
  end if;
  if p_points is null or p_points < 1 or p_points > 100000 then
    raise exception 'Blocked: invalid points amount.';
  end if;
  if p_kind is distinct from 'points_spend' then
    raise exception 'Blocked: unsupported points spend.';
  end if;

  v_ref := coalesce(nullif(trim(coalesce(p_reference, '')), ''), 'points spend');
  if p_idempotency_key is not null and trim(p_idempotency_key) <> '' then
    v_ref := v_ref || ' · ' || trim(p_idempotency_key);
  end if;

  insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
  values (v_uid, 0, 0, 0)
  on conflict (user_id) do nothing;

  select * into v_wallet from public.user_wallets where user_wallets.user_id = v_uid for update;

  if p_idempotency_key is not null and trim(p_idempotency_key) <> '' then
    select count(*) into v_existing from public.wallet_transactions
     where wallet_transactions.user_id = v_uid and kind = p_kind and reference = v_ref;
    if v_existing > 0 then
      return query select v_wallet.points_balance, 0, true;
      return;
    end if;
  end if;

  if v_wallet.points_balance < p_points then
    raise exception 'Blocked: not enough points — you have % pts, this costs % pts.', v_wallet.points_balance, p_points;
  end if;

  update public.user_wallets
     set points_balance = points_balance - p_points, updated_at = now()
   where user_wallets.user_id = v_uid;

  insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, listing_id, reference)
  values (v_uid, p_kind, coalesce(p_amount_naira, -p_points), -p_points, p_listing_id, v_ref);

  return query select v_wallet.points_balance - p_points, p_points, false;
end; $$;
revoke all on function public.spend_my_points(int, text, int, uuid, text, text) from public, anon;
grant execute on function public.spend_my_points(int, text, int, uuid, text, text) to authenticated;

-- ---- 3) Buy a note with points: debit buyer, credit seller, record purchase ----
-- Price, seller and points cost are all read from the listing row here;
-- nothing the client sends about money is trusted beyond the listing id.
create or replace function public.purchase_note_with_points(
  p_listing_id uuid, p_idempotency_key text default null
)
returns table (status text, points_charged int, price_naira int, buyer_points int, seller_naira int, already_purchased boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_listing record;
  v_listing_json jsonb;
  v_price int;
  v_points int;
  v_seller uuid;
  v_ref text := 'Buy with points';
  v_buyer record;
  v_seller_wallet record;
  v_seller_balance int;
  v_existing uuid;
begin
  if v_uid is null then
    raise exception 'Blocked: sign in required.';
  end if;
  if p_idempotency_key is not null and trim(p_idempotency_key) <> '' then
    v_ref := v_ref || ' · ' || trim(p_idempotency_key);
  end if;

  select * into v_listing from public.notes_market_listings where id = p_listing_id for update;
  if not found then
    raise exception 'Blocked: this note is not on the server yet — open the Notes Market and try again.';
  end if;
  v_listing_json := to_jsonb(v_listing);
  if coalesce(v_listing_json ->> 'review_status', 'approved') <> 'approved' then
    raise exception 'Blocked: this note is still being checked and cannot be bought yet.';
  end if;

  v_price := greatest(0, coalesce(v_listing.price_naira, 0));
  v_seller := v_listing.seller_id;
  if v_seller is not null and v_seller = v_uid then
    raise exception 'Blocked: this is your own note — it is already yours.';
  end if;

  v_points := (round(v_price / 10.0) * 10)::int;
  if v_points <= 0 then v_points := v_price; end if;

  insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
  values (v_uid, 0, 0, 0)
  on conflict (user_id) do nothing;
  if v_seller is not null then
    insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
    values (v_seller, 0, 0, 0)
    on conflict (user_id) do nothing;
  end if;

  select * into v_buyer from public.user_wallets where user_wallets.user_id = v_uid for update;

  -- Already bought (or a double-tap raced us): never debit twice.
  select id into v_existing from public.notes_market_purchases
   where listing_id = p_listing_id and buyer_id = v_uid for update;
  if found then
    if v_seller is not null then
      select uw.naira_balance into v_seller_balance from public.user_wallets uw where uw.user_id = v_seller;
    end if;
    return query select 'already_purchased'::text, 0, v_price, v_buyer.points_balance, coalesce(v_seller_balance, 0), true;
    return;
  end if;

  if v_price > 0 and v_buyer.points_balance < v_points then
    raise exception 'Blocked: not enough points — you have % pts, this note is % pts.', v_buyer.points_balance, v_points;
  end if;

  if v_price > 0 then
    update public.user_wallets
       set points_balance = points_balance - v_points, updated_at = now()
     where user_wallets.user_id = v_uid;
    insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, listing_id, reference)
    values (v_uid, 'points_spend', -v_price, -v_points, p_listing_id, v_ref);
  end if;

  v_seller_balance := 0;
  if v_seller is not null and v_price > 0 then
    select * into v_seller_wallet from public.user_wallets where user_wallets.user_id = v_seller for update;
    update public.user_wallets
       set naira_balance = naira_balance + v_price, updated_at = now()
     where user_wallets.user_id = v_seller;
    v_seller_balance := v_seller_wallet.naira_balance + v_price;
    insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, listing_id, reference)
    values (v_seller, 'points_credit', v_price, v_points, p_listing_id,
            'points sale' || case when p_idempotency_key is not null and trim(p_idempotency_key) <> ''
                                  then ' · ' || trim(p_idempotency_key) else '' end);
    begin
      insert into public.notifications (user_id, kind, title, body, href)
      values (v_seller, 'note_sale', 'Your note sold — ₦' || v_price,
              'Someone paid with points. You got ₦' || v_price || ' in money.', '/notes-market');
    exception when others then
      null;
    end;
  elsif v_seller is not null then
    select uw.naira_balance into v_seller_balance from public.user_wallets uw where uw.user_id = v_seller;
  end if;

  insert into public.notes_market_purchases (listing_id, buyer_id, amount_naira, status)
  values (p_listing_id, v_uid, v_price, 'paid');

  return query select 'purchased'::text, case when v_price > 0 then v_points else 0 end, v_price,
                      v_buyer.points_balance - case when v_price > 0 then v_points else 0 end,
                      v_seller_balance, false;
end; $$;
revoke all on function public.purchase_note_with_points(uuid, text) from public, anon;
grant execute on function public.purchase_note_with_points(uuid, text) to authenticated;

-- ---- 4) Reopen a full group purchase with 100 pts; seller credited face price again ----
create or replace function public.reopen_group_with_points(
  p_listing_id uuid, p_idempotency_key text default null
)
returns table (status text, points_charged int, price_naira int, buyer_points int, seller_naira int, already_processed boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_listing record;
  v_price int;
  v_seller uuid;
  v_ref text := 'Group reopen (min 100 pts)';
  v_buyer record;
  v_seller_wallet record;
  v_seller_balance int;
  v_existing int;
begin
  if v_uid is null then
    raise exception 'Blocked: sign in required.';
  end if;
  if p_idempotency_key is not null and trim(p_idempotency_key) <> '' then
    v_ref := v_ref || ' · ' || trim(p_idempotency_key);
  end if;

  select * into v_listing from public.notes_market_listings where id = p_listing_id for update;
  if not found then
    raise exception 'Blocked: this note is not on the server yet — open the Notes Market and try again.';
  end if;
  v_price := greatest(0, coalesce(v_listing.price_naira, 0));
  v_seller := v_listing.seller_id;
  if v_seller is not null and v_seller = v_uid then
    raise exception 'Blocked: this is your own note.';
  end if;

  insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
  values (v_uid, 0, 0, 0)
  on conflict (user_id) do nothing;
  if v_seller is not null then
    insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
    values (v_seller, 0, 0, 0)
    on conflict (user_id) do nothing;
  end if;

  select * into v_buyer from public.user_wallets where user_wallets.user_id = v_uid for update;

  if p_idempotency_key is not null and trim(p_idempotency_key) <> '' then
    select count(*) into v_existing from public.wallet_transactions
     where wallet_transactions.user_id = v_uid and kind = 'group_reopen' and reference = v_ref;
    if v_existing > 0 then
      if v_seller is not null then
        select uw.naira_balance into v_seller_balance from public.user_wallets uw where uw.user_id = v_seller;
      end if;
      return query select 'already_processed'::text, 0, v_price, v_buyer.points_balance, coalesce(v_seller_balance, 0), true;
      return;
    end if;
  end if;

  if v_buyer.points_balance < 100 then
    raise exception 'Blocked: not enough points — reopening costs 100 pts, you have % pts.', v_buyer.points_balance;
  end if;

  update public.user_wallets
     set points_balance = points_balance - 100, updated_at = now()
   where user_wallets.user_id = v_uid;
  insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, listing_id, reference)
  values (v_uid, 'group_reopen', -v_price, -100, p_listing_id, v_ref);

  v_seller_balance := 0;
  if v_seller is not null and v_price > 0 then
    select * into v_seller_wallet from public.user_wallets where user_wallets.user_id = v_seller for update;
    update public.user_wallets
       set naira_balance = naira_balance + v_price, updated_at = now()
     where user_wallets.user_id = v_seller;
    v_seller_balance := v_seller_wallet.naira_balance + v_price;
    insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, listing_id, reference)
    values (v_seller, 'points_credit', v_price, 100, p_listing_id,
            'points sale' || case when p_idempotency_key is not null and trim(p_idempotency_key) <> ''
                                  then ' · ' || trim(p_idempotency_key) else '' end);
    begin
      insert into public.notifications (user_id, kind, title, body, href)
      values (v_seller, 'note_sale', 'Your note sold — ₦' || v_price,
              'Someone paid with points. You got ₦' || v_price || ' in money.', '/notes-market');
    exception when others then
      null;
    end;
  elsif v_seller is not null then
    select uw.naira_balance into v_seller_balance from public.user_wallets uw where uw.user_id = v_seller;
  end if;

  return query select 'reopened'::text, 100, v_price, v_buyer.points_balance - 100, v_seller_balance, false;
end; $$;
revoke all on function public.reopen_group_with_points(uuid, text) from public, anon;
grant execute on function public.reopen_group_with_points(uuid, text) to authenticated;

-- ---- 5) Points-pack credit — SERVICE ROLE ONLY (after Paystack verification) ----
create or replace function public.credit_points_purchase(
  p_user_id uuid, p_points int, p_amount_naira int, p_reference text
)
returns table (points_balance int, credited_points int, already_credited boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_wallet record;
  v_ref text;
  v_existing int;
begin
  if p_points is null or p_points < 1 or p_points > 1500 then
    raise exception 'Blocked: invalid points pack.';
  end if;
  if p_amount_naira is null or p_amount_naira < p_points
     or p_amount_naira > ceil(p_points * 1.06)::int then
    raise exception 'Blocked: points pack amount does not match.';
  end if;
  if p_reference is null or length(trim(p_reference)) < 5 then
    raise exception 'Blocked: missing payment reference.';
  end if;
  v_ref := 'points_purchase:' || trim(p_reference);

  insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
  values (p_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;
  select * into v_wallet from public.user_wallets where user_wallets.user_id = p_user_id for update;

  select count(*) into v_existing from public.wallet_transactions
   where wallet_transactions.user_id = p_user_id and kind = 'points_purchase' and reference = v_ref;
  if v_existing > 0 then
    return query select v_wallet.points_balance, 0, true;
    return;
  end if;

  update public.user_wallets
     set points_balance = points_balance + p_points, updated_at = now()
   where user_wallets.user_id = p_user_id;
  insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, reference)
  values (p_user_id, 'points_purchase', p_amount_naira, p_points, v_ref);

  return query select v_wallet.points_balance + p_points, p_points, false;
end; $$;
revoke all on function public.credit_points_purchase(uuid, int, int, text) from public, anon, authenticated;
grant execute on function public.credit_points_purchase(uuid, int, int, text) to service_role;

-- ---- 6) Verified cash sale credit — SERVICE ROLE ONLY (after Paystack verification / webhook) ----
create or replace function public.credit_verified_note_sale(
  p_buyer_id uuid, p_listing_id uuid, p_amount_naira int, p_reference text
)
returns table (status text, seller_naira int, already_credited boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_listing record;
  v_price int;
  v_seller uuid;
  v_ref text;
  v_existing uuid;
  v_seller_wallet record;
  v_seller_balance int := 0;
begin
  if p_reference is null or length(trim(p_reference)) < 5 then
    raise exception 'Blocked: missing payment reference.';
  end if;
  v_ref := 'paystack_sale:' || trim(p_reference);

  select * into v_listing from public.notes_market_listings where id = p_listing_id for update;
  if not found then
    raise exception 'Blocked: note not found.';
  end if;
  v_price := greatest(0, coalesce(v_listing.price_naira, 0));
  v_seller := v_listing.seller_id;
  if v_price <= 0 or p_amount_naira is distinct from v_price then
    raise exception 'Blocked: sale amount does not match the note price.';
  end if;
  if v_seller is not null and v_seller = p_buyer_id then
    raise exception 'Blocked: seller cannot buy their own note.';
  end if;

  select id into v_existing from public.notes_market_purchases
   where listing_id = p_listing_id and buyer_id = p_buyer_id for update;
  if found then
    if v_seller is not null then
      select uw.naira_balance into v_seller_balance from public.user_wallets uw where uw.user_id = v_seller;
    end if;
    return query select 'already_credited'::text, coalesce(v_seller_balance, 0), true;
    return;
  end if;

  if v_seller is not null then
    insert into public.user_wallets (user_id, naira_balance, pending_naira, points_balance)
    values (v_seller, 0, 0, 0)
    on conflict (user_id) do nothing;
    select * into v_seller_wallet from public.user_wallets where user_wallets.user_id = v_seller for update;
    update public.user_wallets
       set naira_balance = naira_balance + v_price, updated_at = now()
     where user_wallets.user_id = v_seller;
    v_seller_balance := v_seller_wallet.naira_balance + v_price;
    insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, listing_id, reference)
    values (v_seller, 'sale_credit', v_price, 0, p_listing_id, v_ref);
    begin
      insert into public.notifications (user_id, kind, title, body, href)
      values (v_seller, 'note_sale', 'Your note sold — ₦' || v_price,
              'Someone paid for your note. You got ₦' || v_price || ' in money.', '/notes-market');
    exception when others then
      null;
    end;
  end if;

  insert into public.notes_market_purchases (listing_id, buyer_id, amount_naira, status)
  values (p_listing_id, p_buyer_id, v_price, 'paid');

  return query select case when v_seller is null then 'recorded_no_seller' else 'credited' end::text,
                      v_seller_balance, false;
end; $$;
revoke all on function public.credit_verified_note_sale(uuid, uuid, int, text) from public, anon, authenticated;
grant execute on function public.credit_verified_note_sale(uuid, uuid, int, text) to service_role;

-- End of step 1. Do NOT revoke direct wallet writes here: the old live app
-- still needs them until the phase-2 client is deployed and verified.
