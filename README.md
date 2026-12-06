# AugurEdu

Augur.edu is a Nigerian academic platform that helps students predict university
admission chances, forecast CGPA, study NUC course material, and prepare for
JAMB, WAEC and NECO exams with an AI study buddy.

**Live site:** https://auguredu.lovable.app

> Predictions are statistical guidance, not admission or grading guarantees.

## Features

- **Admission predictor** (`/predictor`) — estimates admission chances across
  40+ federal, state and private Nigerian universities using each university's
  screening formula (JAMB, Post-UTME and O'Level), indigene bonuses where they
  apply, and course cutoffs. Exports a PDF report.
- **CGPA forecaster** (`/cgpa`) — converts continuous assessment (0–30) and
  exam (0–70) scores into letter grades, semester GPA and a projected
  cumulative CGPA on the 5.0 scale.
- **Course library** (`/library`) — readable lecture notes, key terms, exam
  tips and comprehension checks for NUC course codes, with reading XP,
  milestones and a reading log.
- **Exam bank** (`/exam`) — timed CBT-style practice papers built from the
  JAMB / WAEC / NECO question bank, with randomised options and a focused
  retry round for missed or unanswered questions.
- **Augur AI study buddy** (`/chat`) — text and voice chat for JAMB drills,
  past-question patterns, A-grade study blueprints, term-paper and lab-report
  structure, plus PDF and image flashcard generation.
- **Study plan** (`/study-plan`) — a weekly plan tuned to a target CGPA, with
  daily streaks and milestones.
- **Campus** (`/campus`), **weakness analyzer** (`/weakness`), **projects**
  (`/projects`), **search** (`/search`) and **profile/settings** for saved
  student data and study setup.
- **Premium plans** (`/upgrade`) — monthly and yearly tiers paid by Naira
  bank transfer with a reference code, reviewed in the admin payments page
  (`/admin.payments`).

See `public/llms.txt` for a concise machine-readable summary of the product
and `src/routes/how-it-works.tsx` for how the prediction models are calculated.

## Tech stack

- React 19, TypeScript and TanStack Start (SSR), with TanStack Router and Vite
- Tailwind CSS 4, shadcn/ui components on Radix UI, Lucide icons, Recharts
- Supabase for authentication and PostgreSQL, with JavaScript client
  (`@supabase/supabase-js`) and Supabase SQL migrations in `supabase/migrations`
- React Hook Form, Zod, TanStack Query and date-fns
- Cloudflare Workers deployment via Nitro / wrangler (`wrangler.jsonc`)
- Python data-science scripts (kept separate from the web app) using
  scikit-learn, pandas, matplotlib and seaborn

## Getting started

### Prerequisites

- A recent Node.js LTS release, or Bun
- A Supabase project (for auth, database and storage)

### Run the web app

```bash
git clone https://github.com/Xavier235/auguredu.git
cd auguredu
npm install
```

Create a `.env` file with your Supabase credentials:

```bash
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_PROJECT_ID=
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_SUPABASE_PROJECT_ID=
```

Then start the dev server:

```bash
npm run dev
```

Other scripts:

```bash
npm run build    # production build
npm run preview  # preview the production build locally
npm run lint     # run ESLint
npm run format   # format with Prettier
```

Apply the SQL migrations in `supabase/migrations` to your Supabase project
before first use.

### Python prediction model

The scripts in `scripts/` are separate from the web app — the deployed app
runs on Cloudflare Workers (TypeScript) and cannot execute Python. Run them
locally on your machine or in a notebook environment:

```bash
cd scripts
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python academic_predictor_model.py
```

`academic_predictor_model.py` pulls student records from a local PostgreSQL
database, trains an ensemble Random Forest classifier, and exports accuracy
metrics, a classification report, a confusion matrix and feature-importance
charts. Update the database credentials and table name inside
`fetch_data_from_postgres()` before running. See `scripts/README.md` for
details.

## Project structure

```text
src/
  routes/        TanStack Router pages (predictor, cgpa, library, exam, chat…)
  components/    UI components, including shadcn/ui primitives
  lib/           Predictors, CGPA maths, exam bank, library, payments, SEO
  hooks/         Auth, theme and reply-style hooks
  integrations/  Supabase and Lovable integrations
scripts/         Standalone Python ML model scripts
supabase/        Supabase migrations and config
public/          Static assets, robots.txt and llms.txt
roadmap.md       Product roadmap checklist
```

## Deployment

The app builds with `npm run build` and deploys as a TanStack Start app on
Cloudflare Workers (see `wrangler.jsonc`). The live deployment used by the
site is at https://auguredu.lovable.app .

## Roadmap

See [roadmap.md](roadmap.md) for the current checklist.

## Author

Built by [Adebola Temiloluwa Ayinde](https://github.com/Xavier235) (Debola),
Lagos, Nigeria.
