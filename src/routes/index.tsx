import { createFileRoute, Link } from "@tanstack/react-router";
import { pageMeta, canonical, organisationJsonLd } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { IgcseWaitlist } from "@/components/igcse-waitlist";
import { WelcomeBack } from "@/components/welcome-back";
import { useAuth } from "@/hooks/use-auth";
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
  const { user } = useAuth();
  const displayName = typeof user?.user_metadata?.display_name === "string"
    ? user.user_metadata.display_name.trim().split(/\s+/)[0]
    : "";

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="relative">
        <WelcomeBack />
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="orb orb-float left-[-120px] top-[-80px] h-[420px] w-[420px] bg-cyan-400/25" />
          <div className="orb orb-float-slow right-[-140px] top-[40px] h-[480px] w-[480px] bg-violet-500/25" />
          <div className="orb orb-float left-[38%] top-[420px] h-[320px] w-[320px] bg-fuchsia-400/15" />
          <div className="absolute inset-0 bg-grid opacity-70" />
          <div className="absolute inset-0 dark:bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,transparent_40%,rgba(5,5,16,0.18)_100%)]" />
        </div>
        <section className="relative mx-auto max-w-7xl px-6 pt-20 pb-24 md:pt-28">
          <div className="mx-auto max-w-4xl text-center">
            {user && (
              <p className="mb-4 text-sm font-semibold text-primary">
                Welcome back{displayName ? `, ${displayName}` : ""}.
              </p>
            )}
            <div className="mb-8 inline-flex items-center gap-3 rounded-full glass-strong px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-100/90">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-300 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-200" /></span>
              Live · 200k+ student profiles
            </div>

            <h1 className="font-display text-5xl font-bold leading-[0.98] tracking-tight md:text-7xl">
              Predict the academic <br />
              future you're <span className="text-gradient-via">actually building</span>.
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground md:text-xl">
              Augur reads your habits, scores, and ambitions — and tells you, with cold clarity, where you're headed and what to change.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {["JAMB", "WAEC", "NECO", "University courses"].map((t) => (
                <span key={t} className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  Learn {t}
                </span>
              ))}
            </div>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/predictor"
                className="btn-futur btn-shine group inline-flex items-center gap-2 rounded-full px-8 py-4 text-sm font-bold text-white"
              >
                Run my prediction
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                to="/how-it-works"
                className="rounded-full border border-border px-7 py-3.5 text-sm font-medium text-foreground hover:bg-surface"
              >
                How it works &amp; FAQ
              </Link>
            </div>
          </div>

          {/* Stat band */}
          <div className="stagger mx-auto mt-20 grid max-w-4xl grid-cols-1 gap-4 md:grid-cols-3">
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
          {/* floating glass HUD cards */}
          <div className="pointer-events-none absolute right-10 top-24 hidden xl:block float-soft">
            <div className="glass-strong rounded-2xl px-4 py-3 text-xs text-cyan-100 shadow-[0_0_32px_-6px_rgba(34,211,238,0.6)]">
              <span className="futuristic-label text-white/50">Admission</span><br/><span className="font-display text-lg font-bold">87% · High</span>
            </div>
          </div>
          <div className="pointer-events-none absolute left-8 top-[340px] hidden xl:block float-soft" style={{animationDelay:'-2s'}}>
            <div className="glass rounded-2xl px-4 py-3 text-xs text-violet-100">
              <span className="futuristic-label text-white/50">CGPA Forecast</span><br/><span className="font-display text-lg font-bold">4.21 / 5.0</span>
            </div>
          </div>
        </section>

        {/* Three predictors */}
        <section className="mx-auto max-w-7xl px-6 pb-16">
          <div className="mb-12 max-w-2xl">
            <div className="text-xs font-medium uppercase tracking-widest text-primary">
              Three predictions, one form
            </div>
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
                <div className="text-xs font-medium uppercase tracking-widest text-primary">
                  Under the hood
                </div>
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
