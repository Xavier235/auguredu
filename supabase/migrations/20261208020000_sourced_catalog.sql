-- Sourced catalog: universities/courses added online via Search
-- Public read so other people can use them; insert only (no update/delete).
CREATE TABLE IF NOT EXISTS public.sourced_universities (
  id text PRIMARY KEY,
  name text NOT NULL,
  short_name text,
  type text,
  state text,
  source_name text,
  source_url text,
  source_title text,
  source_snippet text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sourced_courses (
  id text PRIMARY KEY,
  code text,
  title text NOT NULL,
  department text,
  level integer,
  semester integer,
  summary text,
  notes_url text,
  source_name text,
  source_title text,
  source_snippet text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sourced_universities_name ON public.sourced_universities (name);
CREATE INDEX IF NOT EXISTS idx_sourced_courses_code ON public.sourced_courses (code);
CREATE INDEX IF NOT EXISTS idx_sourced_courses_title ON public.sourced_courses (title);

ALTER TABLE public.sourced_universities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sourced_courses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sourced_universities_select" ON public.sourced_universities;
DROP POLICY IF EXISTS "sourced_universities_insert" ON public.sourced_universities;
DROP POLICY IF EXISTS "sourced_courses_select" ON public.sourced_courses;
DROP POLICY IF EXISTS "sourced_courses_insert" ON public.sourced_courses;

CREATE POLICY "sourced_universities_select" ON public.sourced_universities
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "sourced_universities_insert" ON public.sourced_universities
  FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "sourced_courses_select" ON public.sourced_courses
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "sourced_courses_insert" ON public.sourced_courses
  FOR INSERT TO anon, authenticated WITH CHECK (true);
