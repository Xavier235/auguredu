-- Section 27 security audit (18 Dec 2026): sourced catalog inserts.
-- Before: anon + authenticated could INSERT public catalog rows (WITH CHECK (true)).
-- After: only signed-in users can insert. Guests keep working via the
-- localStorage fallback already coded in src/routes/search.tsx
-- (persistUniversity/persistCourse), and the service role (seeding/admin SQL)
-- is unaffected because it bypasses RLS.
-- Run whole file in Supabase SQL Editor. Idempotent.

drop policy if exists "sourced_universities_insert" on public.sourced_universities;
drop policy if exists "sourced_courses_insert" on public.sourced_courses;

revoke insert on public.sourced_universities from anon;
revoke insert on public.sourced_courses from anon;

create policy "sourced_universities_insert" on public.sourced_universities
  for insert to authenticated with check (true);
create policy "sourced_courses_insert" on public.sourced_courses
  for insert to authenticated with check (true);
