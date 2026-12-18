-- Leftover audit fix (18 Dec 2026, Debola-approved "fix that" for the two honest leftovers
-- reported after the fc92f62 trigger-guard fix 20261218130000).
-- Leftover A (older triggers raise without logging):
--   guard_withdrawal_eligibility raised 'Withdrawals are locked...' with no audit row, and
--   withdrawal_min_payout raised 'Minimum withdrawal payout...' with no audit row. A raise in a
--   BEFORE trigger rolls back the whole transaction, so any log before it would be lost anyway.
--   Fix, same pattern as fc92f62: log via log_wallet_block first (precise reason), then fail
--   closed WITHOUT raising -- INSERT returns NULL (row skipped), UPDATE returns OLD -- so the
--   caller's transaction commits and the audit+alert rows persist while the blocked row never
--   lands. If the audit insert itself fails, log_wallet_block still raises and aborts (double
--   fail-closed preserved). Blocking conditions are unchanged:
--   eligibility = is_withdrawal_eligible(NEW.user_id) false -> blocked (lecturer-active speed
--   logic unchanged); min payout = 0 < 1000 (and > 0) -> blocked.
--   Firing order note: withdrawal_amount_guard fires first (alphabetical) and already logs
--   below_min_payout (INSERT) / amount_tamper (UPDATE) and skips the row, so these two older
--   triggers are defense-in-depth behind it on the normal paths; they now also log-and-skip
--   instead of raising if they ever decide. request_withdrawal pre-checks already log
--   locked_not_eligible / below_min_payout / insufficient_available and return Blocked before
--   any insert, so the RPC path does not double-log.
--   withdrawal_min_payout becomes security definer (it was not) so its log_wallet_block call
--   executes reliably; CREATE OR REPLACE preserves its existing grants.
-- Leftover B (true concurrent duplicate race hits the unique index with no audit possible):
--   Reproduced live before this fix: two simultaneous request_withdrawal calls with the same
--   idempotency_key -> one Requested, loser HTTP 409 23505 withdrawal_requests_idem_uidx,
--   audit 0 (balance correctly deducted once, but the blocked attempt left no audit line).
--   Two simultaneous direct purchase inserts (same buyer+listing/key) -> one 201, loser
--   HTTP 409 23505, audit 0. Two simultaneous purchase_note_with_points RPC calls were
--   already safe (listing FOR UPDATE + existing-check -> one purchased, one
--   already_purchased, exactly one charge) and stay unchanged in shape.
--   Fix B1: request_withdrawal / purchase_note_with_points / credit_verified_note_sale wrap
--   their purchase/withdrawal insert in a PL/pgSQL sub-block EXCEPTION WHEN unique_violation:
--   log precise reason duplicate_replay, return the existing Blocked/'blocked' shape, with NO
--   points deducted, NO balance moved, NO seller credited (insert-first ordering from fc92f62
--   means nothing has moved yet; subtransaction rollback is confined to the failed insert, so
--   the audit row commits on normal return). Return shapes are unchanged.
--   Fix B2 (direct purchase inserts, which no RPC exception handler can catch because the
--   unique-index check happens after BEFORE triggers): guard_purchase_replay now takes a
--   transaction advisory lock keyed on (buyer, listing), then on (buyer, idempotency_key)
--   when a key is present, in that fixed order, before its existing duplicate checks. A
--   concurrent second insert waits for the first transaction, then its exists-check sees the
--   committed row, logs duplicate_replay and skips the row (INSERT -> NULL) instead of
--   raising 23505. Different buyers/listings do not contend. All existing guard checks
--   (duplicate_replay, negative_amount, rapid_buys) are otherwise unchanged.
-- No client change is needed and none is made: return shapes are unchanged, and live client
-- code already handles them -- request_withdrawal Blocked shows blocked_message with no local
-- deduction; purchase_note_with_points non-purchased/already statuses throw 'purchase was
-- blocked by the server' with no local wallet mutation; recordPurchase treats an empty
-- inserted result or a duplicate error as already-owned; the Paystack webhook returns 500 on
-- 'blocked' (retry then finds already_credited) and verify reports blocked as failed.
-- Unchanged on purpose: RLS, grants (revoke/grant lines below are copied verbatim from
-- 20261218130000), unique indexes, balance constraints, eligibility/fee rules, and all
-- already-proven Blocked reasons/counts on the RPC pre-check paths.

-- ---- 1) Eligibility guard: log, then skip the row instead of raising ----
create or replace function public.guard_withdrawal_eligibility()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_withdrawal_eligible(NEW.user_id) then
    perform public.log_wallet_block(NEW.user_id, 'withdraw_insert', 'locked_not_eligible', 'no prior purchase and not lecturer-active');
    return null;
  end if;
  -- Speed: Premium/Lecturer instant, unlocked Basic/Free processing
  if exists (select 1 from public.profiles
             where id = NEW.user_id and subscription_tier = 'lecturer'
               and (subscription_expires_at is null or subscription_expires_at > now())) then
    NEW.speed := 'instant';
  else
    NEW.speed := 'processing';
  end if;
  return NEW;
end; $$;

-- ---- 2) Minimum-payout guard: security definer, log, then skip instead of raising ----
create or replace function public.withdrawal_min_payout()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.payout_naira is not null and NEW.payout_naira > 0 and NEW.payout_naira < 1000 then
    perform public.log_wallet_block(NEW.user_id,
      case when TG_OP = 'UPDATE' then 'withdraw_update' else 'withdraw_insert' end,
      'below_min_payout', NEW.payout_naira::text);
    if TG_OP = 'UPDATE' then
      return OLD;
    end if;
    return null;
  end if;
  return NEW;
end; $$;

-- ---- 3) Purchase replay guard: serialize concurrent same-buyer inserts, then existing checks ----
create or replace function public.guard_purchase_replay()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Serialize concurrent inserts for the same buyer+listing, then the same
  -- buyer+idempotency_key (fixed order, no deadlock inversion). The lock is
  -- held to transaction end; a waiting second insert then sees the first
  -- committed row in the exists-check below and logs duplicate_replay +
  -- skips instead of hitting the unique index with no audit possible.
  perform pg_advisory_xact_lock(hashtext('purchase:' || NEW.buyer_id::text || ':' || coalesce(NEW.listing_id::text, ''))::bigint);
  if NEW.idempotency_key is not null and NEW.idempotency_key <> '' then
    perform pg_advisory_xact_lock(hashtext('purchase-idem:' || NEW.buyer_id::text || ':' || NEW.idempotency_key)::bigint);
  end if;
  if NEW.idempotency_key is not null and NEW.idempotency_key <> '' and exists (
    select 1 from public.notes_market_purchases
    where buyer_id = NEW.buyer_id and idempotency_key = NEW.idempotency_key
      and (NEW.id is null or id is distinct from NEW.id)
  ) then
    perform public.log_wallet_block(NEW.buyer_id, 'purchase', 'duplicate_replay', NEW.idempotency_key);
    return null;
  end if;
  if NEW.amount_naira < 0 then
    perform public.log_wallet_block(NEW.buyer_id, 'purchase', 'negative_amount', NEW.amount_naira::text);
    return null;
  end if;
  -- Rapid-buy throttle: max 10 purchases per buyer per minute (locks the action, not the account).
  if (select count(*) from public.notes_market_purchases
      where buyer_id = NEW.buyer_id and created_at > now() - interval '1 minute') >= 10 then
    perform public.log_wallet_block(NEW.buyer_id, 'purchase', 'rapid_buys', '>=10 purchases in 1 minute');
    return null;
  end if;
  return NEW;
end; $$;

-- ---- 4) request_withdrawal: unique_violation-safe insert (body otherwise verbatim from 20261218130000) ----
create or replace function public.request_withdrawal(
  p_user_id uuid, p_payout_naira int, p_bank_name text, p_account_number text, p_account_name text,
  p_idempotency_key text default null
)
returns table (id uuid, amount_naira int, fee_naira int, payout_naira int, status text, speed text, new_balance int, blocked_message text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_wallet record;
  v_fee int;
  v_gross int;
  v_speed text;
  v_id uuid;
  v_recent int;
  v_exist_id uuid; v_exist_gross int; v_exist_fee int; v_exist_payout int;
  v_exist_status text; v_exist_speed text; v_bal int;
begin
  -- Caller must be the owner (service role passes auth.uid() = null and is allowed through).
  if auth.uid() is not null and auth.uid() <> p_user_id then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'auth_mismatch', 'auth.uid() <> p_user_id');
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, 0,
      'Blocked: withdrawal does not belong to your account.'::text;
    return;
  end if;

  -- Idempotent replay: same key returns the existing request, no second deduction.
  if p_idempotency_key is not null and p_idempotency_key <> '' then
    select w.id, w.amount_naira, w.fee_naira, w.payout_naira, w.status, w.speed
      into v_exist_id, v_exist_gross, v_exist_fee, v_exist_payout, v_exist_status, v_exist_speed
    from public.withdrawal_requests w
    where w.user_id = p_user_id and w.idempotency_key = p_idempotency_key;
    if found then
      select uw.naira_balance into v_bal from public.user_wallets uw where uw.user_id = p_user_id;
      return query select v_exist_id, v_exist_gross, v_exist_fee, v_exist_payout, v_exist_status, v_exist_speed, coalesce(v_bal, 0), null::text;
      return;
    end if;
  end if;

  -- Rate guard: max 5 withdrawal attempts per user per 5 minutes.
  select count(*) into v_recent from public.withdrawal_requests
   where user_id = p_user_id and created_at > now() - interval '5 minutes';
  if v_recent >= 5 then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'rate_limited', v_recent::text || ' attempts in 5 minutes');
    select uw.naira_balance into v_bal from public.user_wallets uw where uw.user_id = p_user_id;
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, coalesce(v_bal, 0),
      'Blocked: too many withdrawal attempts — try again shortly.'::text;
    return;
  end if;

  -- Lock the wallet row: concurrent requests serialize here, so the same balance cannot be spent twice.
  select * into v_wallet from public.user_wallets where user_id = p_user_id for update;
  if not found then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'no_wallet', '');
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, 0,
      'Blocked: wallet not found.'::text;
    return;
  end if;

  -- Eligibility recomputed from ledger (same rule as v49): lecturer-active OR any qualifying purchase.
  if not (
    exists (select 1 from public.profiles where id = p_user_id and subscription_tier = 'lecturer'
            and (subscription_expires_at is null or subscription_expires_at > now()))
    or exists (select 1 from public.notes_market_purchases where buyer_id = p_user_id and amount_naira > 0
               and status in ('paid','approved','settled'))
    or exists (select 1 from public.wallet_transactions where user_id = p_user_id and kind = 'points_purchase' and amount_points > 0)
    or exists (select 1 from public.wallet_transactions where user_id = p_user_id and kind = 'points_spend' and amount_points < 0)
  ) then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'locked_not_eligible', 'no prior purchase and not lecturer-active');
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Withdrawals are locked — buy a note to unlock withdrawals.'::text;
    return;
  end if;

  -- Server-side amount validation + fee recompute (never trust client fee/gross).
  if p_payout_naira is null or p_payout_naira < 1000 then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'below_min_payout', coalesce(p_payout_naira::text, 'null'));
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: minimum withdrawal is ₦1,000 payout.'::text;
    return;
  end if;
  if p_account_number is null or p_account_number !~ '^[0-9]{10}$' then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'bad_account_number', coalesce(p_account_number, 'null'));
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: enter a 10-digit account number.'::text;
    return;
  end if;
  if coalesce(trim(p_bank_name), '') = '' or coalesce(trim(p_account_name), '') = '' then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'missing_bank_details', '');
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: enter bank name and account name.'::text;
    return;
  end if;

  v_fee := greatest(50, round(p_payout_naira * 0.15)::int);
  v_gross := p_payout_naira + v_fee;

  if v_gross > v_wallet.naira_balance then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'insufficient_available',
      'available=' || v_wallet.naira_balance || ' gross=' || v_gross);
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      format('Blocked: amount is more than your Available balance. Need ₦%s to deduct (payout ₦%s + fee ₦%s), you have ₦%s. Locked money cannot be re-spent.',
        v_gross, p_payout_naira, v_fee, v_wallet.naira_balance)::text;
    return;
  end if;

  if exists (select 1 from public.profiles where id = p_user_id and subscription_tier = 'lecturer'
             and (subscription_expires_at is null or subscription_expires_at > now())) then
    v_speed := 'instant';
  else
    v_speed := 'processing';
  end if;

  -- Atomic deduction: wallet + withdrawal row + ledger entry, all in this one transaction.
  -- Row inserted FIRST (same transaction): if guard_withdrawal_amounts blocks it, the trigger
  -- returns NULL for the row (audit already logged by the trigger and commits with this return),
  -- v_id stays null, and we return Blocked with the wallet untouched. No compensation needed.
  begin
    insert into public.withdrawal_requests
      (user_id, amount_naira, fee_naira, payout_naira, bank_name, account_number, account_name, status, speed, idempotency_key)
    values
      (p_user_id, v_gross, v_fee, p_payout_naira, trim(p_bank_name), p_account_number, trim(p_account_name), 'Requested', v_speed,
       nullif(trim(coalesce(p_idempotency_key, '')), ''))
    returning id into v_id;
  exception when unique_violation then
    -- True concurrent replay: the wallet-row lock serialized us, the winner committed
    -- the same idempotency_key, and withdrawal_requests_idem_uidx stopped this insert.
    -- The sub-block rollback is confined to the failed insert (no deduction had happened
    -- yet), so this audit row commits on normal return. Exactly one deduction stands.
    perform public.log_wallet_block(p_user_id, 'withdraw', 'duplicate_replay',
      coalesce(nullif(trim(coalesce(p_idempotency_key, '')), ''), 'withdrawal_requests_idem_uidx'));
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: duplicate withdrawal request — already processed. Nothing was deducted twice.'::text;
    return;
  end;
  if v_id is null then
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: withdrawal amounts failed server check (payout + fee must equal deducted, fee 15% min ₦50).'::text;
    return;
  end if;

  update public.user_wallets set
    naira_balance = naira_balance - v_gross,
    bank_name = trim(p_bank_name), bank_account_number = p_account_number, bank_account_name = trim(p_account_name),
    updated_at = now()
  where user_id = p_user_id;

  insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, reference)
  values (p_user_id, 'withdrawal', -v_gross, 0,
    'Withdrawal requested — payout ' || p_payout_naira || ', fee ' || v_fee || ', total deducted ' || v_gross || ' (locked at request)');

  select uw.naira_balance into v_bal from public.user_wallets uw where uw.user_id = p_user_id;
  return query select v_id, v_gross, v_fee, p_payout_naira, 'Requested'::text, v_speed, coalesce(v_bal, 0), null::text;
end; $$;
revoke all on function public.request_withdrawal(uuid, int, text, text, text, text) from public, anon;
grant execute on function public.request_withdrawal(uuid, int, text, text, text, text) to authenticated;

-- ---- 5) purchase_note_with_points: unique_violation-safe insert (body otherwise verbatim) ----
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
  v_purchase_id uuid;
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

  -- Purchase row FIRST (same transaction): if guard_purchase_replay blocks it, the trigger
  -- returns NULL for the row (audit already logged and commits with this return), v_purchase_id
  -- stays null, and we return 'blocked' before any points move.
  begin
    insert into public.notes_market_purchases (listing_id, buyer_id, amount_naira, status)
    values (p_listing_id, v_uid, v_price, 'paid')
    returning id into v_purchase_id;
  exception when unique_violation then
    -- A race the listing lock/existing-check could not serialize (e.g. a direct
    -- purchase insert landed in between): the unique index stopped this insert
    -- before any points moved, so log the duplicate and return the existing
    -- 'blocked' shape. The sub-block rollback is confined to the failed insert,
    -- so the audit row commits on normal return.
    perform public.log_wallet_block(v_uid, 'purchase', 'duplicate_replay',
      coalesce(nullif(trim(coalesce(p_idempotency_key, '')), ''), p_listing_id::text));
    return query select 'blocked'::text, 0, v_price, v_buyer.points_balance, 0, false;
    return;
  end;
  if v_purchase_id is null then
    return query select 'blocked'::text, 0, v_price, v_buyer.points_balance, 0, false;
    return;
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

  return query select 'purchased'::text, case when v_price > 0 then v_points else 0 end, v_price,
                      v_buyer.points_balance - case when v_price > 0 then v_points else 0 end,
                      v_seller_balance, false;
end; $$;
revoke all on function public.purchase_note_with_points(uuid, text) from public, anon;
grant execute on function public.purchase_note_with_points(uuid, text) to authenticated;

-- ---- 6) credit_verified_note_sale: unique_violation-safe insert (body otherwise verbatim) ----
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
  v_purchase_id uuid;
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

  -- Purchase row FIRST (same transaction): if guard_purchase_replay blocks it, the trigger
  -- returns NULL for the row (audit already logged and commits with this return), v_purchase_id
  -- stays null, and we return 'blocked' before the seller is credited. Callers treat 'blocked'
  -- as a failure (webhook returns 500 so Paystack retries; verify function reports failed).
  begin
    insert into public.notes_market_purchases (listing_id, buyer_id, amount_naira, status)
    values (p_listing_id, p_buyer_id, v_price, 'paid')
    returning id into v_purchase_id;
  exception when unique_violation then
    -- Same confined-rollback duplicate handling as purchase_note_with_points:
    -- seller is not credited here; the caller treats 'blocked' as failure
    -- (webhook returns 500 for Paystack retry, which then finds the existing
    -- purchase and returns 'already_credited').
    perform public.log_wallet_block(p_buyer_id, 'purchase', 'duplicate_replay', v_ref);
    return query select 'blocked'::text, 0, false;
    return;
  end;
  if v_purchase_id is null then
    return query select 'blocked'::text, 0, false;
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

  return query select case when v_seller is null then 'recorded_no_seller' else 'credited' end::text,
                      v_seller_balance, false;
end; $$;
revoke all on function public.credit_verified_note_sale(uuid, uuid, int, text) from public, anon, authenticated;
grant execute on function public.credit_verified_note_sale(uuid, uuid, int, text) to service_role;
select pg_notify('pgrst', 'reload schema');
