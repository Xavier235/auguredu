-- Academic timetables (verified seeds only, source_url required; never invent dates)
-- NOTE: do NOT run until owner approves (pending manual SQL run).
create table if not exists public.academic_timetables (
  id uuid primary key default gen_random_uuid(),
  body text not null, -- waec | neco | jamb | post_utme | university
  institution text not null, -- e.g. 'WAEC SSCE School', 'LASU'
  session_label text not null, -- e.g. '2026'
  start_date date,
  end_date date,
  exam_start date,
  exam_end date,
  source_url text,
  published_note text not null default 'date not officially published yet',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.academic_timetables enable row level security;
drop policy if exists "academic_timetables public read" on public.academic_timetables;
create policy "academic_timetables public read" on public.academic_timetables for select using (true);
grant select on public.academic_timetables to anon, authenticated;
grant all on public.academic_timetables to service_role;

insert into public.academic_timetables (body, institution, session_label, start_date, end_date, exam_start, exam_end, source_url, published_note) values
('waec','WAEC SSCE School Candidates','2026', null, null, '2026-04-21','2026-06-19','https://www.waecnigeria.org/sites/default/files/2026-03/FINAL%20TIMETABLE%20WASSCE%20(SC)%202026%20-%20NIGERIA.pdf','Official final timetable 2026.'),
('neco','NECO SSCE Internal','2026', null, null, '2026-06-15','2026-07-23','https://neco.gov.ng/2026%20SSCE%20INTERNAL%20TIMETABLE-2.pdf','Official SSCE internal timetable 2026.'),
('neco','NECO SSCE External','2026', null, null, '2026-11-04','2026-11-21','https://neco.gov.ng/2026%20SSCE%20EXTERNAL%20TIMETABLE.pdf','Official SSCE external timetable 2026.'),
('jamb','JAMB UTME','2026', null, null, '2026-04-16','2026-04-25','https://www.jamb.gov.ng/Bulletin/2026/JAMBULLETIN_26-01-2026.pdf','Official JAMB bulletin 2026. Mock 28 Mar 2026.'),
('university','LASU','2025/2026','2025-09-15','2026-06-05','2026-01-12','2026-06-26','https://lasu.edu.ng/home/news/read.php?id=576','LASU calendar: lectures to 6 Feb 2026 (exams 12 Jan-6 Feb), second semester 2 Mar-5 Jun 2026, extended exams 1-26 Jun 2026, break 27 Jul-23 Oct 2026, new session 26 Oct 2026 (extended).'),
('waec','WAEC SSCE Private','2026', null, null, null, null, null,'date not officially published yet'),
('university','University (general)','2026', null, null, null, null, null,'date not officially published yet');
