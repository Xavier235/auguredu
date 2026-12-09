import { createFileRoute, Link } from "@tanstack/react-router";
import { Component, type ReactNode } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { WelcomeBack } from "@/components/welcome-back";
import { FirstLoginTutorial } from "@/components/first-login-tutorial";
import { DashboardContinue } from "@/components/dashboard-continue";
import { FeatureBanner } from "@/components/feature-banner";
import { useAuth } from "@/hooks/use-auth";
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
  Lightbulb,
  Check,
  UserRound,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: pageMeta({
      title: "Augur.edu — Your grades, without the guesswork",
      description:
        "Course notes, AI study buddies, past questions, homework boards and admission + CGPA predictions for Nigerian students. Free to start.",
      path: "/",
    }),
    links: canonical("/"),
  }),
  component: HomePreview,
});

const chip = "inline-flex h-11 w-11 items-center justify-center rounded-2xl";
const card =
  "min-w-0 break-words rounded-3xl border border-border bg-card p-4 sm:p-6 text-card-foreground shadow-sm";

function HomeworkBand() {
  return (
    <div className="overflow-hidden rounded-[28px] border border-amber-500/40 bg-card p-4 sm:p-6 text-card-foreground shadow-[0_18px_40px_-20px_rgba(217,119,6,0.35)] md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-amber-600 dark:text-amber-300">
            <BellRing className="h-3.5 w-3.5" />
            Homework, deadlines & assignments
          </p>
          <h2 className="mt-3 text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
            Never miss a submission
          </h2>
        </div>
        <Link
          to="/study-plan"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-amber-500 px-4 sm:px-6 py-3 text-sm font-bold text-white hover:bg-amber-600"
        >
          Open homework board
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="mt-8 grid min-w-0 gap-3 sm:gap-4 md:grid-cols-3">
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
  );
}

function ToolsGrid() {
  return (
    <div className="mt-8 grid min-w-0 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
              ? "block rounded-3xl border border-amber-500/50 bg-card p-6 text-card-foreground shadow-[0_14px_30px_-16px_rgba(217,119,6,0.4)]"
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
  );
}

function WhyGrid({ trimmed = false }: { trimmed?: boolean }) {
  const items = [
    {
      icon: BookOpen,
      title: "Course Notes & Library",
      body: trimmed
        ? "91 NUC courses, free notes & source links."
        : "91 NUC certified courses in one searchable vault. Search CSC 101 or BCH 101, free notes with source links.",
      to: "/courses",
      cta: "Browse notes",
      tint: "border-violet-500/25 bg-violet-500/10 text-primary",
    },
    {
      icon: Sparkles,
      title: "Study Buddy + Professor",
      body: trimmed
        ? "Free uni help + Professor exam coach."
        : "Two AIs in one chat. Study Buddy is free 20/day for uni work; Professor coaches JAMB / WAEC / NECO.",
      to: "/chat",
      cta: "Open chat",
      tint: "border-violet-500/25 bg-violet-500/10 text-primary",
    },
    {
      icon: ClipboardList,
      title: "Quiz & past questions",
      body: trimmed
        ? "Notes → practice questions, spaced reps."
        : "Turn notes into practice questions and drill verified past papers with spaced repetition.",
      to: "/quiz",
      cta: "Start a quiz",
      tint: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300",
    },
    {
      icon: TrendingUp,
      title: "One Readiness score",
      body: trimmed
        ? "Admission + CGPA + quizzes in one number."
        : "Admission chance + CGPA forecast + quiz performance — one honest number so you know what to fix.",
      to: "/predictor",
      cta: "Check readiness",
      tint: "border-violet-500/25 bg-violet-500/10 text-primary",
    },
  ];
  return (
    <div className="mx-auto mt-10 grid min-w-0 max-w-4xl gap-3 sm:gap-4 md:grid-cols-2">
      {items.map((f) => (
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
  );
}

function GuestHome() {
  return (
    <>
      {/* Hero — guests only */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-14 pb-16 md:pt-24 md:pb-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Made for Nigerian students
          </p>
          <h1 className="mt-5 text-[clamp(1.95rem,7.5vw,3.6rem)] font-semibold leading-[1.05] tracking-tight text-foreground break-words [text-wrap:balance] md:text-6xl md:leading-tight">
            Your grades, without <span className="text-primary">the guesswork</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
            Notes scattered across WhatsApp, 11PM panic, no idea if you are
            ready — Augur puts your courses, predictions and homework in one
            calm place.
          </p>
          <div className="mx-auto mt-5 grid max-w-xl gap-2 text-left">
            {[
              "Admission chance in 60 seconds — honest, not a guess",
              "91 NUC courses with free notes & source links",
              "Study Buddy free 20/day + homework board that never forgets",
            ].map((b) => (
              <li key={b} className="flex items-start gap-2 text-sm text-foreground">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{b}</span>
              </li>
            ))}
          </div>
          <div className="mx-auto mt-8 flex w-full max-w-xl flex-col items-stretch justify-center gap-3 sm:max-w-none sm:flex-row sm:items-center">
            <Link
              to="/predictor"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground hover:opacity-90 sm:w-auto"
            >
              Run prediction in 60 seconds
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/chat"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-border bg-card px-7 py-3.5 text-sm font-semibold text-foreground hover:bg-muted sm:w-auto"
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

      {/* Stats — guests */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6 pb-16">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { k: "Free", v: "to start", s: "No card required" },
            { k: "94%", v: "prediction accuracy", s: "Holdout validated" },
            { k: "91", v: "NUC courses", s: "Course notes vault" },
          ].map((s) => (
            <div key={s.k} className={card + " text-center"}>
              <p className="text-2xl font-semibold text-foreground">{s.k}</p>
              <p className="mt-1 text-sm font-medium text-foreground">{s.v}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{s.s}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Profile importance — guests */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6 pb-16">
        <div className="rounded-[28px] border border-violet-500/25 bg-card p-6 text-card-foreground shadow-sm md:p-8">
          <div className="flex flex-col items-start gap-4 md:flex-row md:items-center">
            <div className={chip + " border border-violet-500/25 bg-violet-500/10 text-primary"}>
              <UserRound className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-2xl font-semibold text-foreground">
                Finish your profile in 2 minutes
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Photo, @username, university & department — so classmates can
                find you by @username and start a chat in one tap.
              </p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                People find you by @username on Campus.
              </p>
            </div>
            <Link
              to="/auth"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 sm:px-6 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              Sign up & set up profile <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Why Augur — guests */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2 className="mx-auto max-w-2xl text-center text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
          Why Augur
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm text-muted-foreground">
          Notes scattered across WhatsApp groups and exam panic at 11PM end here.
        </p>
        <WhyGrid />
      </section>

      {/* Homework preview — guests */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <HomeworkBand />
      </section>

      {/* Tools — guests */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2 className="text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
          All the tools, homework first
        </h2>
        <ToolsGrid />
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

      {/* 3 steps — guests */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2 className="text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
          Ready in 3 steps
        </h2>
        <div className="mt-8 grid min-w-0 gap-3 sm:gap-4 md:grid-cols-3">
          {[
            {
              n: "1",
              title: "Pick university & courses",
              body: "Choose your school or type any university you are in. Add your courses or search by topic.",
            },
            {
              n: "2",
              title: "Predict & practise",
              body: "Run your admission prediction, then drill course notes, past questions and short quizzes.",
            },
            {
              n: "3",
              title: "Watch readiness climb",
              body: "One Readiness score shows if your admission chance, CGPA and quizzes are improving.",
            },
          ].map((s) => (
            <div key={s.n} className={card}>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {s.n}
              </span>
              <h3 className="mt-4 text-base font-semibold text-foreground">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Study tips — guests */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2 className="text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
          Study tips that actually stick
        </h2>
        <div className="mt-8 grid min-w-0 gap-3 sm:gap-4 md:grid-cols-3">
          {[
            {
              icon: Lightbulb,
              title: "Spaced repetition",
              body: "Short quizzes today, again tomorrow, again in a week — Augur spaces them for you.",
            },
            {
              icon: FileText,
              title: "Past questions first",
              body: "Drill verified past papers before new notes. Most exam questions repeat their patterns.",
            },
            {
              icon: BellRing,
              title: "Protect your sleep",
              body: "Keep your sleep consistent and your timetable alerts on. Tired brains forget.",
            },
          ].map((t) => (
            <div key={t.title} className={card}>
              <div className={chip + " border border-border bg-muted text-primary"}>
                <t.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-foreground">{t.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing preview — guests */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2 className="text-center text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
          Free to start
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm text-muted-foreground">
          Start free. Upgrade when you want more chat, drills and coaching.
        </p>
        <div className="mt-10 grid min-w-0 gap-3 sm:gap-4 md:grid-cols-3">
          {[
            {
              name: "Free",
              price: "₦0",
              per: "forever",
              perks: ["Study Buddy 20 chats/day", "91 NUC course notes", "Admission predictor"],
              cta: "Create free account",
              to: "/auth",
              featured: false,
            },
            {
              name: "Basic (Pro)",
              price: "₦5,000",
              per: "per month",
              perks: ["Unlimited study chat", "PDF / image uploads", "Past-question practice"],
              cta: "See Basic",
              to: "/pricing",
              featured: false,
            },
            {
              name: "Lecturer",
              price: "₦8,000",
              per: "per month",
              perks: ["Professor Augur coach", "JAMB / WAEC / NECO drills", "Worked examples"],
              cta: "See Lecturer",
              to: "/pricing",
              featured: true,
            },
          ].map((p) => (
            <div
              key={p.name}
              className={
                p.featured
                  ? "rounded-3xl border border-amber-500/50 bg-card p-6 text-card-foreground shadow-sm"
                  : card
              }
            >
              <p className="text-sm font-semibold text-foreground">{p.name}</p>
              <p className="mt-2 text-3xl font-semibold text-foreground">{p.price}</p>
              <p className="text-xs text-muted-foreground">{p.per}</p>
              <ul className="mt-4 space-y-2">
                {p.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {perk}
                  </li>
                ))}
              </ul>
              <Link
                to={p.to}
                className={
                  p.featured
                    ? "mt-6 inline-flex w-full items-center justify-center rounded-full bg-amber-500 px-5 py-3 text-sm font-bold text-white hover:bg-amber-600"
                    : "mt-6 inline-flex w-full items-center justify-center rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90"
                }
              >
                {p.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA — guests */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-20">
        <div className="rounded-[28px] border border-border bg-card p-5 sm:p-8 text-center text-card-foreground md:p-12">
          <h2 className="text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
            Ready in about 3 minutes
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground md:text-base">
            Pick your university & courses → predict and practise → watch your
            readiness climb. Free to start, no card required — Study Buddy is free
            20 chats a day.
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/auth"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground hover:opacity-90 sm:w-auto"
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
    </>
  );
}

function DashboardHome() {
  return (
    <>
      {/* Greeting tab — signed-in only (full greeting preserved) */}
      <WelcomeBack />

      {/* Continue — what to do next, what you missed */}
      <DashboardContinue />

      {/* Homework first — signed-in dashboard */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-8 pb-16 md:pb-20">
        <HomeworkBand />
      </section>

      {/* Quick tools — signed-in daily habit */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2 className="text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
          Quick tools
        </h2>
        <div className="mt-8 grid min-w-0 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: MessageCircle, title: "Study Buddy", body: "Uni help, free 20/day.", to: "/chat", homework: false },
            { icon: BookOpen, title: "Course notes", body: "91 NUC courses + library.", to: "/courses", homework: false },
            { icon: FileText, title: "Exams", body: "Uni + Post-UTME, uni-paced.", to: "/exam", homework: true },
            { icon: ClipboardList, title: "Quiz", body: "JAMB / WAEC / NECO drills.", to: "/quiz", homework: true },
          ].map((t) => (
            <Link
              key={t.title}
              to={t.to}
              className={
                t.homework
                  ? "block rounded-3xl border border-amber-500/50 bg-card p-6 text-card-foreground shadow-[0_14px_30px_-16px_rgba(217,119,6,0.4)]"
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
                    Daily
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

      {/* Why trimmed — signed-in */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2 className="mx-auto max-w-2xl text-center text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
          Why Augur
        </h2>
        <WhyGrid trimmed />
      </section>

      {/* Stats strip — signed-in accessible */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-20">
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-3xl border border-border bg-card px-4 sm:px-6 py-4 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-primary" /> 94% accuracy
          </span>
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" /> 91 NUC courses
          </span>
          <span className="inline-flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" /> Study Buddy free 20/day
          </span>
        </div>
      </section>
    </>
  );
}

class DashboardBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch() {}
  render() {
    if (this.state.hasError) {
      return (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
          <div className="rounded-3xl border border-border bg-card p-5 text-card-foreground">
            <p className="text-base font-semibold text-foreground">Your dashboard hit a snag — showing a safe fallback.</p>
            <p className="mt-1 text-sm text-muted-foreground">Your notes, chat and homework are still safe. Tap below to keep going.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/courses" className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Course notes</Link>
              <Link to="/chat" className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground">Chat</Link>
              <Link to="/study-plan" className="inline-flex min-h-[44px] items-center rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-white">Homework</Link>
            </div>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

function HomeSkeleton() {
  return (
    <>
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-8">
        <div className="animate-pulse rounded-3xl border border-border bg-card p-5">
          <div className="h-5 w-48 rounded bg-muted" />
          <div className="mt-2 h-4 w-32 rounded bg-muted" />
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-6">
        <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0,1,2,3].map(i => <div key={i} className="animate-pulse rounded-3xl border border-border bg-card p-6"><div className="h-11 w-11 rounded-2xl bg-muted" /><div className="mt-3 h-4 w-24 rounded bg-muted" /><div className="mt-2 h-3 w-32 rounded bg-muted" /></div>)}
        </div>
      </section>
    </>
  );
}

function Home() {
  const { user, loading } = useAuth();
  const isAuthed = !!user;
  return (
    <div className="relative min-h-dvh w-full max-w-full overflow-x-hidden bg-background text-foreground">
      <SiteHeader />
      <FeatureBanner />
      <main className="w-full min-w-0 max-w-full overflow-x-hidden">
        {loading ? <HomeSkeleton /> : isAuthed ? <DashboardBoundary><DashboardHome /></DashboardBoundary> : <GuestHome />}
      </main>
      <SiteFooter />
      {!loading && isAuthed ? <FirstLoginTutorial /> : null}
    </div>
  );
}
