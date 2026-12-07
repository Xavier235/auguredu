-- Grandfathered premium: emails that had premium on the old (Lovable Cloud) database
-- get their tier restored automatically on signup in the new Supabase project.
create table if not exists public.premium_restore (
  email text primary key,
  tier text not null check (tier in ('pro', 'lecturer')),
  expires_at timestamptz
);
alter table public.premium_restore enable row level security;
revoke all on public.premium_restore from anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare r record;
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  );
  if new.email is not null then
    select * into r from public.premium_restore where lower(email) = lower(new.email);
    if found then
      update public.profiles set subscription_tier = r.tier, subscription_expires_at = r.expires_at where id = new.id;
    end if;
  end if;
  return new;
end;
$$;
-- restore for already-registered users (run after inserting rows into premium_restore):
-- update public.profiles p set subscription_tier = r.tier, subscription_expires_at = coalesce(p.subscription_expires_at, r.expires_at)
-- from public.premium_restore r join auth.users au on lower(au.email) = lower(r.email) where au.id = p.id;
