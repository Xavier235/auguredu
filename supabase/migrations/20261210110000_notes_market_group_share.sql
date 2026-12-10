-- Notes Market: group-share columns on purchases.
-- Code works WITHOUT this file (localStorage fallback). Idempotent — safe to run more than once.
-- One purchase covers 5 people (buyer + 4 group members). At 5/5 it locks;
-- any group member can reopen with min 100 pts, resetting share_count for the next 5.
-- Debola: run this ONE file whole in Supabase -> SQL Editor -> Run.
-- Copy everything from this comment down to the last line, paste, press Run.

alter table public.notes_market_purchases
  add column if not exists share_count int not null default 0,
  add column if not exists share_max int not null default 5,
  add column if not exists shared_with_user_ids uuid[] not null default '{}',
  add column if not exists group_id uuid,
  add column if not exists last_reopened_at timestamptz;

comment on column public.notes_market_purchases.share_count is 'People (incl. buyer) who have used this purchase. Locks at share_max.';
comment on column public.notes_market_purchases.share_max is 'Strict limit: 5 people per purchase.';
comment on column public.notes_market_purchases.shared_with_user_ids is 'User ids allowed to download/view this purchase via the buyer group share.';
comment on column public.notes_market_purchases.last_reopened_at is 'Last time a group member reopened a full purchase with 100 pts.';

-- Group members can read purchases shared with their study group (guarded; harmless if tables differ).
do $$
begin
  if exists (select 1 from information_schema.tables
             where table_schema = 'public' and table_name = 'study_group_members') then
    drop policy if exists "shared purchases readable by group" on public.notes_market_purchases;
    execute $q$
      create policy "shared purchases readable by group"
      on public.notes_market_purchases
      for select to authenticated
      using (
        exists (
          select 1 from public.study_group_members m
          where m.group_id = public.notes_market_purchases.group_id
            and m.user_id = auth.uid()
        )
        or auth.uid() = any (public.notes_market_purchases.shared_with_user_ids)
      )
    $q$;
  end if;
exception when others then
  null; -- never block the column migration on policy shape
end $$;

grant select, insert, update on public.notes_market_purchases to authenticated;

-- Ledger: reopen entries use kind = 'group_reopen' on wallet_transactions (no column change needed).
