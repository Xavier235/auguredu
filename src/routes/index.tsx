import { createFileRoute, Link } from "@tanstack/react-router";
import { pageMeta, canonical, organisationJsonLd } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { IgcseWaitlist } from "@/components/igcse-waitlist";
import { WelcomeBack } from "@/components/welcome-back";
import { SpaceHero } from "@/components/space-hero";
import {
  ArrowRight,
  Brain,
  Target,
  TrendingUp,
  GraduationCap,
  ChartLine,
  Compass,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: pageMeta({
      title: "Augur.edu — Learn JAMB, WAEC, NECO and University Courses",
      description:
        "Predict admission chances at LASU, UNILAG, UI, OAU and more, forecast your CGPA, and practise JAMB/WAEC/NECO quizzes — free, with an AI study buddy.",
      path: "/",
    }),
    links: canonical("/"),
    scripts: organisationJsonLd(),
  }),

  component: Home,
});

function Home() {

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="relative">
        <WelcomeBack />
        <SpaceHero />

        {/* Stat band */}
        <section id="space-hero-next" className="relative mx-auto max-w-7xl scroll-mt-24 px-6 py-16">
          <div className="stagger mx-auto grid max-w-4xl grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { k: "94%", v: "Grade-prediction accuracy on holdout set", sub: "HOLDOUT · VALIDATED" },
              { k: "60s", v: "Average time to your first result", sub: "AVG · 12 SIGNALS" },
              { k: "200k+", v: "Student profiles powering the model", sub: "DATASET · LIVE" },
            ].map((s) => (
              <div key={s.k} className="glass hud-corner group relative overflow-hidden rounded-3xl p-6 transition-all duration-300 hover:-translate-y-2 hover:border-cyan-300/40 hover:shadow-[0_20px_50px_-16px_rgba(34,211,238,0.45)]">
                <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-cyan-400/20 blur-2xl transition-opacity group-hover:opacity-100" />
                <div className="futuristic-label text-cyan-200/70">{s.sub}</div>
                <div className="mt-3 font-display text-5xl font-bold tracking-tight text-white drop-shadow-[0_0_18px_rgba(34,211,238,0.35)]">
                  {s.k}
                </div>
                <div className="mt-2 text-sm leading-relaxed text-white/55">{s.v}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Three predictors */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="mb-12 max-w-2xl">
            <p className="space-eyebrow text-primary">Three predictions, one form</p>
            <span className="space-rule mt-4" aria-hidden="true" />
            <h2 className="mt-3 font-display text-4xl font-semibold md:text-5xl">
              Everything an advisor would tell you — in seconds.
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                icon: GraduationCap,
                title: "JAMB admission predictor",
                body: "Haven't entered school yet? Plug in your JAMB, Post-UTME and O'Level — see which courses you'll get in for at any Nigerian university.",
                to: "/predictor",
                cta: "Run admission predictor",
              },
              {
                icon: ChartLine,
                title: "CGPA forecaster",
                body: "Already in university? Enter your CA and exam scores — get accurate semester GPA and projected CGPA on the 5.0 scale.",
                to: "/cgpa",
                cta: "Forecast my CGPA",
              },
              {
                icon: Compass,
                title: "Personal study workflow",
                body: "A weekly plan tuned to your target CGPA, sleep and attendance — with streaks and rewards for every day you show up.",
                to: "/study-plan",
                cta: "Build my study plan",
              },
            ].map((f, i) => (
              <Link
                key={i}
                to={f.to}
                className="glass tilt-card hud-corner group relative flex flex-col overflow-hidden rounded-[28px] p-7 hover:border-cyan-300/40 hover:shadow-[0_28px_60px_-20px_rgba(34,211,238,0.45)]"
              >
                <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-400/15 to-violet-500/15 shadow-[0_0_24px_-6px_rgba(34,211,238,0.6)]">
                  <f.icon className="h-5 w-5 text-foreground" />
                </div>
                <h3 className="font-display text-xl font-semibold">{f.title}</h3>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                  {f.body}
                </p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                  {f.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </section>


        {/* How signal works */}
        <section className="mx-auto max-w-7xl px-6 py-20">
          <div className="glass rounded-3xl p-10 md:p-14">
            <div className="grid items-center gap-12 md:grid-cols-2">
              <div>
                <p className="space-eyebrow text-primary">Under the hood</p>
                <span className="space-rule mt-4" aria-hidden="true" />
                <h2 className="mt-3 font-display text-4xl font-semibold leading-tight">
                  We weigh what actually moves the needle.
                </h2>
                <p className="mt-5 text-muted-foreground">
                  Our model assigns each signal a research-backed weight. GPA and test history dominate. Sleep and extracurriculars play meaningful supporting roles. Nothing here is magic — it's just math, applied honestly.
                </p>
                <Link
                  to="/how-it-works"
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-glow"
                >
                  See the full weighting →
                </Link>
              </div>

              <div className="space-y-3">
                {[
                  { label: "Current GPA", w: 30 },
                  { label: "Past test average", w: 25 },
                  { label: "Study hours / week", w: 18 },
                  { label: "Attendance", w: 15 },
                  { label: "Sleep consistency", w: 7 },
                  { label: "Extracurriculars", w: 5 },
                ].map((row) => (
                  <div key={row.label} className="flex items-center gap-4">
                    <div className="w-44 text-sm text-muted-foreground">
                      {row.label}
                    </div>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                        style={{ width: `${row.w * 3.2}%` }}
                      />
                    </div>
                    <div className="w-10 text-right font-display text-sm font-semibold">
                      {row.w}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Why */}
        <section className="mx-auto max-w-7xl px-6 py-16">
          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Brain,
                title: "No vague advice",
                body: "Specific numbers, specific improvements. You'll know exactly what +5 points looks like.",
              },
              {
                icon: Target,
                title: "Calibrated honesty",
                body: "We won't pretend a 2.4 GPA gets you into Harvard. Real expectations beat false hope.",
              },
              {
                icon: TrendingUp,
                title: "Built to improve",
                body: "Run it monthly. Watch the predicted score climb as your habits change.",
              },
            ].map((f, i) => (
              <div key={i} className="rounded-2xl border border-border/60 bg-surface/40 p-6">
                <f.icon className="h-5 w-5 text-primary" />
                <h3 className="mt-4 font-display text-lg font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-7xl px-6 py-20">
          <div className="glow-border relative overflow-hidden rounded-[32px] p-12 text-center md:p-20">
            <div className="absolute inset-0 bg-gradient-to-br from-cyan-400/15 via-violet-500/15 to-fuchsia-500/10" />
            <div className="absolute inset-0 bg-grid opacity-20" />
            <div className="relative">
              <h2 className="font-display text-4xl font-semibold text-primary-foreground md:text-5xl">
                Curious what you're really capable of?
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-primary-foreground/80">
                Six fields. Sixty seconds. One honest answer.
              </p>
              <Link
                to="/predictor"
                className="mt-8 inline-flex items-center gap-2 rounded-full bg-background px-7 py-3.5 text-sm font-medium text-foreground hover:bg-surface-elevated"
              >
                Start the predictor
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
        <IgcseWaitlist />
      </main>

      <SiteFooter />
    </div>
  );
}
