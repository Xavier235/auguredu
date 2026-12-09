import { createFileRoute, Link } from "@tanstack/react-router";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { WelcomeBack } from "@/components/welcome-back";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Clock3,
  FileText,
  GraduationCap,
  MessageCircle,
  Sparkles,
  Target,
  Users,
  TrendingUp,
  BellRing,
  AlertCircle,
} from "lucide-react";

export const Route = createFileRoute("/home-preview")({
  head: () => ({
    meta: pageMeta({
      title: "Augur.edu — Your grades, without the guesswork",
      description:
        "Course notes, AI study buddies, past questions, homework boards and admission + CGPA predictions for Nigerian students. Free to start.",
      path: "/home-preview",
    }),
    links: canonical("/home-preview"),
  }),
  component: HomePreview,
});

const chip = "inline-flex h-11 w-11 items-center justify-center rounded-2xl";
const card =
  "rounded-3xl border border-border bg-card p-6 text-card-foreground shadow-sm";

function HomePreview() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main>
        <WelcomeBack />

        {/* Hero — calm, CampusPal-inspired */}
        <section className="mx-auto max-w-7xl px-6 pt-14 pb-12 md:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Made for Nigerian students
            </p>
            <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight text-foreground md:text-6xl">
              Your grades, without <span className="text-primary">the guesswork</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
              Course notes, an AI study buddy, past questions, your homework board and
              honest admission + CGPA predictions — in one calm place, so you can focus
              on what comes next.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/predictor"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Run admission predictor
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/chat"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-7 py-3.5 text-sm font-semibold text-foreground hover:bg-muted"
              >
                <MessageCircle className="h-4 w-4 text-primary" />
                Chat with Study Buddy
              </Link>
            </div>
            <p className="mt-4 text-xs font-medium text-muted-foreground">
              Free to start · No card required · 20 free chats a day
            </p>
          </div>
        </section>

        {/* Stat band — clean cards, no dark tiles */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { k: "94%", v: "Grade-prediction accuracy on holdout set", sub: "HOLDOUT VALIDATED" },
              { k: "60s", v: "Average time to your first result", sub: "AVG 12 SIGNALS" },
              { k: "91", v: "NUC certified courses in Course Notes", sub: "COURSE NOTES LIVE" },
            ].map((s) => (
              <div key={s.k + s.sub} className={card}>
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                  {s.sub}
                </div>
                <div className="mt-2 text-4xl font-bold tracking-tight text-foreground">{s.k}</div>
                <p className="mt-1 text-sm text-muted-foreground">{s.v}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Pain points */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              What is holding you back
            </p>
            <h2 className="mt-2 text-3xl font-semibold text-foreground md:text-4xl">
              The scramble is not your fault
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: BookOpen,
                title: "Your notes are everywhere",
                body: "Phone screenshots, random notebooks, a Google Doc you cannot find, your coursemate's laptop. Chaos.",
              },
              {
                icon: Clock3,
                title: "It is 11PM and you are stuck",
                body: "No lecturer to ask, no smart friend online — just you, confusion and rising panic.",
              },
              {
                icon: AlertCircle,
                title: "Studying everything, keeping nothing",
                body: "Cramming textbooks and 3-hour lectures, then still failing one past question. Passive reading, no retention.",
              },
              {
                icon: Target,
                title: "You have no idea if you are ready",
                body: "Until you sit in the exam hall and realise you spent 20 hours mastering the wrong topics.",
              },
            ].map((p) => (
              <div key={p.title} className={card}>
                <div className={`${chip} border border-border bg-muted text-primary`}>
                  <p.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-foreground">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 4 solves */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              How Augur solves it
            </p>
            <h2 className="mt-2 text-3xl font-semibold text-foreground md:text-4xl">
              One calm home base for your semester
            </h2>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {[
              {
                icon: BookOpen,
                title: "Course Notes & Library — unified",
                body: "Every NUC certified course in one searchable vault. Search CSC 101, MTH 201, BCH 101 — free notes with clear source links, plus the full University Library.",
                to: "/courses",
                cta: "Browse course notes",
                tint: "border-violet-500/25 bg-violet-500/10 text-primary",
              },
              {
                icon: Sparkles,
                title: "Study Buddy + Professor Augur AI",
                body: "Two AIs in one chat. Study Buddy helps with university coursework (free 20 chats a day). Professor Augur is your JAMB / WAEC / NECO coach on Lecturer Premium.",
                to: "/chat",
                cta: "Open chat",
                tint: "border-violet-500/25 bg-violet-500/10 text-primary",
              },
              {
                icon: ClipboardList,
                title: "Quiz & past questions that stick",
                body: "Turn notes into practice questions, drill verified past questions, and let spaced repetition bring back your hardest topics right before you forget them.",
                to: "/quiz",
                cta: "Start a quiz",
                tint: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300",
              },
              {
                icon: TrendingUp,
                title: "One Predictive Readiness score",
                body: "Admission chance + CGPA forecast + quiz performance merged into one honest readiness number — so you know what to fix next.",
                to: "/predictor",
                cta: "Check readiness",
                tint: "border-violet-500/25 bg-violet-500/10 text-primary",
              },
            ].map((f) => (
              <div key={f.title} className={card}>
                <div className={`${chip} border ${f.tint}`}>
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-xl font-semibold text-foreground">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
                <Link
                  to={f.to}
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                >
                  {f.cta} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* HOMEWORK band — elevated, amber, cannot miss */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="overflow-hidden rounded-[28px] border border-amber-500/40 bg-card p-6 text-card-foreground shadow-[0_18px_40px_-20px_rgba(217,119,6,0.35)] md:p-10">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-amber-600 dark:text-amber-300">
                  <BellRing className="h-3.5 w-3.5" />
                  Homework, deadlines &amp; assignments
                </p>
                <h2 className="mt-3 text-3xl font-semibold text-foreground md:text-4xl">
                  Never miss a submission again
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
                  Your assignments, lab reports and group deadlines in one board, with
                  15-minute class alerts and a study plan that reminds you before things
                  break.
                </p>
              </div>
              <Link
                to="/study-plan"
                className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-white hover:bg-amber-600"
              >
                Open homework board
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: ClipboardList,
                  tag: "Assignments",
                  title: "Coursework Task Board",
                  body: "Assignments, lab reports and group projects with deadlines — a prioritised checklist saved on your device.",
                  to: "/study-plan",
                  cta: "Manage tasks",
                },
                {
                  icon: FileText,
                  tag: "Deadline",
                  title: "Past Questions & CBT",
                  body: "Verified past papers and timed CBT practice under real exam pressure, before it counts.",
                  to: "/exam",
                  cta: "Practise now",
                },
                {
                  icon: CalendarDays,
                  tag: "Homework",
                  title: "Timetable & Alerts",
                  body: "Weekly lectures and venues with a 15-minute alert before class begins — no more wrong halls.",
                  to: "/timetable",
                  cta: "View timetable",
                },
                {
                  icon: Clock3,
                  tag: "Reminders",
                  title: "Study Plan + Reminders",
                  body: "A weekly plan tuned to your target CGPA, with streaks and reminders for every day you show up.",
                  to: "/study-plan",
                  cta: "Build my plan",
                },
              ].map((h) => (
                <div
                  key={h.title}
                  className="rounded-3xl border border-amber-500/30 bg-background p-5 text-foreground"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300">
                      <h.icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      {h.tag}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-foreground">{h.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{h.body}</p>
                  <Link
                    to={h.to}
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-600 hover:underline dark:text-amber-300"
                  >
                    {h.cta} <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Tools grid — homework first */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              All the tools. One workspace.
            </p>
            <h2 className="mt-2 text-3xl font-semibold text-foreground md:text-4xl">
              Everything for your semester, homework first
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: ClipboardList,
                title: "Homework Board",
                body: "Assignments, lab reports and group deadlines checklist.",
                to: "/study-plan",
                homework: true,
              },
              {
                icon: FileText,
                title: "Past Questions",
                body: "Verified past papers + timed CBT practice.",
                to: "/exam",
                homework: true,
              },
              {
                icon: CalendarDays,
                title: "Timetable",
                body: "Lectures, venues and 15-min class alerts.",
                to: "/timetable",
                homework: true,
              },
              {
                icon: Sparkles,
                title: "Chat",
                body: "Study Buddy for uni, Professor for JAMB/WAEC/NECO.",
                to: "/chat",
                homework: false,
              },
              {
                icon: BookOpen,
                title: "Course Notes & Library",
                body: "91 NUC certified courses + searchable notes vault.",
                to: "/courses",
                homework: false,
              },
              {
                icon: GraduationCap,
                title: "JAMB Predictor",
                body: "Chance per course and school, not generic.",
                to: "/predictor",
                homework: false,
              },
              {
                icon: TrendingUp,
                title: "CGPA Forecaster",
                body: "Semester GPA + target CGPA on 5.0 scale.",
                to: "/cgpa",
                homework: false,
              },
              {
                icon: Users,
                title: "Campus",
                body: "Find classmates, group chats and study rooms.",
                to: "/campus",
                homework: false,
              },
            ].map((t) => (
              <Link
                key={t.title}
                to={t.to}
                className={
                  t.homework
                    ? "rounded-3xl border border-amber-500/50 bg-card p-6 text-card-foreground shadow-[0_14px_30px_-16px_rgba(217,119,6,0.4)]"
                    : card + " block"
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={
                      t.homework
                        ? chip + " border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300"
                        : chip + " border border-border bg-muted text-primary"
                    }
                  >
                    <t.icon className="h-5 w-5" />
                  </span>
                  {t.homework ? (
                    <span className="rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      Homework
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-3 text-base font-semibold text-foreground">{t.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t.body}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* 3 steps */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Start in minutes
            </p>
            <h2 className="mt-2 text-3xl font-semibold text-foreground md:text-4xl">
              Your semester. Ready in minutes.
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { n: "01", t: "Pick university & courses", b: "Tell Augur your school and courses. Takes about 3 minutes." },
              { n: "02", t: "Predict & practise", b: "Run your predictor, quota your homework board, ask Study Buddy, drill past questions." },
              { n: "03", t: "Watch readiness climb", b: "Your score improves as you show up — no more exam-hall surprises." },
            ].map((s) => (
              <div key={s.n} className={card}>
                <div className="text-sm font-bold tracking-[0.2em] text-primary">{s.n}</div>
                <h3 className="mt-2 text-lg font-semibold text-foreground">{s.t}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.b}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Study tips */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="rounded-3xl border border-border bg-card p-6 text-card-foreground md:p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Study tips &amp; student insights
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-foreground md:text-3xl">
              Campus survival hacks, tested by students ahead of you
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {[
                { t: "Record the 7AM lecture", b: "Transcribe it into notes the same day, then quiz yourself before Friday." },
                { t: "One past question a day", b: "A verified question every morning beats one panic night before exams." },
                { t: "Protect your sleep streak", b: "Augur rewards consistent sleep — it measurably moves your prediction." },
              ].map((x) => (
                <div key={x.t} className="rounded-2xl border border-border bg-background p-5">
                  <h3 className="font-semibold text-foreground">{x.t}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{x.b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="rounded-3xl border border-border bg-card p-8 text-center text-card-foreground md:p-12">
            <h2 className="text-3xl font-semibold text-foreground md:text-4xl">
              Free to start, no card required
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground md:text-base">
              Study Buddy is free for 20 chats a day. Upgrade to Pro for university
              features and Lecturer for Professor Augur exam coaching.
            </p>
            <Link
              to="/pricing"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              See plans <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-7xl px-6 pb-20">
          <div className="rounded-[28px] border border-border bg-card p-8 text-center text-card-foreground md:p-14">
            <h2 className="text-3xl font-semibold text-foreground md:text-5xl">
              Stop letting campus stress you out
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground md:text-base">
              Join students who study smarter, stress less, and actually have time for a
              life outside academics.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Create free account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/chat"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-7 py-3.5 text-sm font-semibold text-foreground hover:bg-muted"
              >
                Try the AI first
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
