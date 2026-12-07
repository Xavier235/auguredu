-- Usernames for profile search and direct messaging.
-- Username is the human-handle people search by ("@joshua123"); it is
-- separate from the private auth email and may be changed freely.

alter table public.profiles
  add column if not exists username text;

alter table public.profiles
  drop constraint if exists profiles_username_format;

alter table public.profiles
  add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9][a-z0-9_]{2,23}$');

create unique index if not exists profiles_username_unique_idx
  on public.profiles (username)
  where username is not null;

create or replace function public.make_username_candidate(base text, uid uuid)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  cleaned text;
  candidate text;
  suffix int := 0;
begin
  cleaned := lower(regexp_replace(split_part(coalesce(base, ''), '@', 1), '[^a-z0-9]+', '_', 'g'));
  cleaned := regexp_replace(cleaned, '^_+|_+$', '', 'g');
  cleaned := btrim(cleaned, '_');

  if cleaned is null or cleaned = '' then
    cleaned := 'student';
  end if;

  if length(cleaned) < 3 then
    cleaned := cleaned || substring(replace(uid::text, '-', '') for greatest(1, 3 - length(cleaned)));
  end if;

  if cleaned !~ '^[a-z0-9]' then
    cleaned := 'u_' || cleaned;
  end if;

  cleaned := substring(cleaned for 24);

  loop
    if suffix = 0 then
      candidate := cleaned;
    else
      candidate := substring(cleaned for greatest(3, 24 - length(suffix::text) - 1)) || '_' || suffix::text;
    end if;

    if not exists (select 1 from public.profiles where username = candidate and id <> uid) then
      return candidate;
    end if;

    suffix := suffix + 1;
  end loop;
end;
$$;

create or replace function public.set_profile_username()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  email_prefix text;
begin
  if new.username is null then
    select split_part(email, '@', 1) into email_prefix
      from auth.users
     where id = new.id;

    new.username := public.make_username_candidate(
      coalesce(nullif(new.display_name, ''), nullif(email_prefix, ''), 'student'),
      new.id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_username_before_write on public.profiles;
create trigger profiles_username_before_write
  before insert or update of username on public.profiles
  for each row execute function public.set_profile_username();

-- Backfill existing profiles from display name, falling back to the email
-- prefix from auth.users. Existing rows with unsafe/duplicate generated
-- candidates get numbered suffixes by the generator above.
do $$
declare
  p record;
  email_prefix text;
begin
  for p in select * from public.profiles order by created_at, id loop
    if p.username is null then
      select split_part(email, '@', 1) into email_prefix
        from auth.users
       where id = p.id;

      update public.profiles
         set username = public.make_username_candidate(
           coalesce(nullif(p.display_name, ''), nullif(email_prefix, ''), 'student'),
           p.id
         )
       where id = p.id;
    end if;
  end loop;
end;
$$;

-- Let signed-in people search people who opted in to discovery (their study
-- profile has discoverable = true). App code selects only public profile
-- fields: id, display_name, username, avatar_url.
create policy "Discoverable profiles are viewable by authenticated users"
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1
        from public.study_profiles sp
       where sp.user_id = public.profiles.id
         and sp.discoverable = true
    )
  );
