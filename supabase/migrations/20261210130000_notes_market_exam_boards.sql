-- Notes Market: expand beyond university to JAMB / WAEC / NECO.
-- Idempotent — safe to run more than once. Code works without this file
-- (localStorage fallback + `?? "university"`); run to sync exam_board column,
-- backfill existing rows, and seed demo exam notes matching the quiz subjects.
alter table public.notes_market_listings add column if not exists exam_board text not null default 'university';

-- Constrain to the four boards when the column exists (idempotent check).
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

-- Backfill any legacy rows that were university handouts.
update public.notes_market_listings
set exam_board = 'university'
where exam_board is null or exam_board not in ('university', 'jamb', 'waec', 'neco');

-- Demo exam notes (original, syllabus-based — NOT past papers).
insert into public.notes_market_listings (id, seller_name, title, course_code, subject, exam_board, description, content, price_naira, verified, verified_by, created_at)
values
  ('a0000000-0000-4000-8000-000000000005', 'Seyi (demo)', 'JAMB Physics — Mechanics & Waves crash notes', 'JAMB/PHY', 'Physics', 'jamb', 'Newton laws, moments and wave formulae with worked drills for JAMB.', E'JAMB Physics crash notes:\n1. F = ma, moment = F x distance; equilibrium needs resultant force and moment zero.\n2. Work-energy: KE = 1/2 mv^2.\n3. Waves: v = f x lambda; echo time = 2d / v.\nDrill: 5 kg at 10 m/s — KE? Answer: 250 J.', 800, true, 'Lecturer review', now() - interval '5 hours'),
  ('a0000000-0000-4000-8000-000000000006', 'Ngozi (demo)', 'WAEC Chemistry — Acids, Bases & Salts', 'WAEC/CHEM', 'Chemistry', 'waec', 'pH, indicators and salt preparation in WAEC theory style.', E'WAEC Chemistry notes:\n1. pH < 7 acidic, > 7 alkaline; indicators show the pH range.\n2. Soluble salts: precipitation method; insoluble salts: acid + metal, then filter.\n3. Neutralisation: acid + base -> salt + water.\nTip: write equations with state symbols.', 700, true, 'Lecturer review', now() - interval '6 hours'),
  ('a0000000-0000-4000-8000-000000000007', 'Emeka (demo)', 'NECO Biology — Cell & Transport summary', 'NECO/BIO', 'Biology', 'neco', 'Cell organelles, diffusion and active transport for NECO objective.', E'NECO Biology notes:\n1. Organelles: nucleus (control), ribosome (protein), mitochondria (energy).\n2. Diffusion: high to low concentration; needs no energy.\n3. Active transport: low to high concentration; needs energy (ATP).\nDrill: which needs energy? Answer: active transport.', 600, false, null, now() - interval '7 hours'),
  ('a0000000-0000-4000-8000-000000000008', 'Halima (demo)', 'JAMB Use of English — Concord & Idioms pack', 'JAMB/ENG', 'Use of English', 'jamb', 'Grammatical concord, prepositions and idioms with past-style drills.', E'JAMB English pack:\n1. Neither...nor / either...or: the verb agrees with the nearer subject.\n2. Prepositions: agree TO, congratulate ON, depend ON.\n3. Idioms: ''burn the candle at both ends'' = work excessively hard.\nPractice: Neither the principal nor the teachers ___ present. Answer: were.', 500, true, 'Lecturer review', now() - interval '8 hours')
on conflict (id) do update set
  exam_board = excluded.exam_board,
  price_naira = excluded.price_naira,
  verified = excluded.verified,
  verified_by = excluded.verified_by;
