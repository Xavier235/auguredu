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
  FileText,
  GraduationCap,
  MessageCircle,
  Sparkles,
  TrendingUp,
  BellRing,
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

        {/* Hero — calm, decluttered */}
        <section className="mx-auto max-w-7xl px-6 pt-14 pb-16 md:pt-24 md:pb-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Made for Nigerian students
            </p>
            <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight text-foreground md:text-6xl">
              Your grades, without <span className="text-primary">the guesswork</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
              Course notes, an AI study buddy, past questions and your homework
              board in one calm place.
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
              Free to start · 94% prediction accuracy · 91 NUC courses
            </p>
          </div>
        </section>

        {/* Why Augur — one short 2x2 (pains folded into solves) */}
        <section className="mx-auto max-w-7xl px-6 pb-16 md:pb-20">
          <h2 className="mx-auto max-w-2xl text-center text-3xl font-semibold text-foreground md:text-4xl">
            Why Augur
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-sm text-muted-foreground">
            Notes scattered across WhatsApp groups and exam panic at 11PM end here.
          </p>
          <div className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-2">
            {[
              {
                icon: BookOpen,
                title: "Course Notes & Library",
                body: "91 NUC certified courses in one searchable vault. Search CSC 101 or BCH 101, free notes with source links.",
                to: "/courses",
                cta: "Browse notes",
                tint: "border-violet-500/25 bg-violet-500/10 text-primary",
              },
              {
                icon: Sparkles,
                title: "Study Buddy + Professor Augur",
                body: "Two AIs in one chat. Study Buddy is free 20/day for uni work; Professor coaches JAMB / WAEC / NECO.",
                to: "/chat",
                cta: "Open chat",
                tint: "border-violet-500/25 bg-violet-500/10 text-primary",
              },
              {
                icon: ClipboardList,
                title: "Quiz & past questions",
                body: "Turn notes into practice questions and drill verified past papers with spaced repetition.",
                to: "/quiz",
                cta: "Start a quiz",
                tint: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300",
              },
              {
                icon: TrendingUp,
                title: "One Readiness score",
                body: "Admission chance + CGPA forecast + quiz performance — one honest number so you know what to fix.",
                to: "/predictor",
                cta: "Check readiness",
                tint: "border-violet-500/25 bg-violet-500/10 text-primary",
              },
            ].map((f) => (
              <div key={f.title} className={card}>
                <div className={`${chip} border ${f.tint}`}>
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-foreground">{f.title}</h3>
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

        {/* HOMEWORK band — amber, trimmed to 3 */}
        <section className="mx-auto max-w-7xl px-6 pb-16 md:pb-20">
          <div className="overflow-hidden rounded-[28px] border border-amber-500/40 bg-card p-6 text-card-foreground shadow-[0_18px_40px_-20px_rgba(217,119,6,0.35)] md:p-10">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-amber-600 dark:text-amber-300">
                  <BellRing className="h-3.5 w-3.5" />
                  Homework, deadlines &amp; assignments
                </p>
                <h2 className="mt-3 text-3xl font-semibold text-foreground md:text-4xl">
                  Never miss a submission
                </h2>
              </div>
              <Link
                to="/study-plan"
                className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-white hover:bg-amber-600"
              >
                Open homework board
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {[
                {
                  icon: ClipboardList,
                  tag: "Assignments",
                  title: "Coursework Task Board",
                  body: "Assignments and lab reports with deadlines in one checklist.",
                  to: "/study-plan",
                  cta: "Manage tasks",
                },
                {
                  icon: FileText,
                  tag: "Deadline",
                  title: "Past Questions & CBT",
                  body: "Verified past papers + timed CBT under real exam pressure.",
                  to: "/exam",
                  cta: "Practise now",
                },
                {
                  icon: CalendarDays,
                  tag: "Homework",
                  title: "Timetable & Alerts",
                  body: "Lectures and venues with a 15-minute alert before class.",
                  to: "/timetable",
                  cta: "View timetable",
                },
              ].map((h) => (
                <div
                  key={h.title}
                  className="rounded-3xl border border-amber-500/30 bg-background p-6 text-foreground"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300">
                      <h.icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      {h.tag}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-foreground">{h.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{h.body}</p>
                  <Link
                    to={h.to}
                    className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-600 hover:underline dark:text-amber-300"
                  >
                    {h.cta} <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Tools — 4 tiles, homework first */}
        <section className="mx-auto max-w-7xl px-6 pb-16 md:pb-20">
          <h2 className="text-3xl font-semibold text-foreground md:text-4xl">
            All the tools, homework first
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: ClipboardList,
                title: "Homework Board",
                body: "Assignments, lab reports and deadlines.",
                to: "/study-plan",
                homework: true,
              },
              {
                icon: FileText,
                title: "Past Questions",
                body: "Verified past papers + timed CBT.",
                to: "/exam",
                homework: true,
              },
              {
                icon: CalendarDays,
                title: "Timetable",
                body: "Lectures, venues and alerts.",
                to: "/timetable",
                homework: true,
              },
              {
                icon: Sparkles,
                title: "Chat",
                body: "Study Buddy for uni, Professor for exams.",
                to: "/chat",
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
                <h3 className="mt-4 text-base font-semibold text-foreground">{t.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{t.body}</p>
              </Link>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            Also:{" "}
            <Link to="/courses" className="font-semibold text-primary hover:underline">
              Course Notes
            </Link>
            {" · "}
            <Link to="/predictor" className="font-semibold text-primary hover:underline">
              JAMB Predictor
            </Link>
            {" · "}
            <Link to="/cgpa" className="font-semibold text-primary hover:underline">
              CGPA
            </Link>
            {" · "}
            <Link to="/campus" className="font-semibold text-primary hover:underline">
              Campus
            </Link>
          </p>
        </section>

        {/* How it works — one compact strip + short CTA */}
        <section className="mx-auto max-w-7xl px-6 pb-20">
          <div className="rounded-[28px] border border-border bg-card p-8 text-center text-card-foreground md:p-12">
            <h2 className="text-3xl font-semibold text-foreground md:text-4xl">
              Ready in about 3 minutes
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground md:text-base">
              Pick your university &amp; courses → predict and practise → watch your
              readiness climb. Free to start, no card required — Study Buddy is free
              20 chats a day.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Create free account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/pricing"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-7 py-3.5 text-sm font-semibold text-foreground hover:bg-muted"
              >
                See plans
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
