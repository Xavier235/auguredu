import { createFileRoute, Link } from "@tanstack/react-router";
import { Component, type ReactNode, useEffect, useRef, useState } from "react";
import { pageMeta, canonical, organisationJsonLd } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PopDivider, SubjectAccordion } from "@/components/poppy-landing";
import { WelcomeBack } from "@/components/welcome-back";
import { QuestsCard } from "@/components/quests-card";
import { QuestRewardClaim } from "@/components/quest-reward-claim";
import { DashboardContinue } from "@/components/dashboard-continue";
import { useAuth } from "@/hooks/use-auth";
import { getSeasonalTheme, seasonalContent } from "@/lib/seasonal";
import {
  estimatePointerVelocity,
  formatTranslateTransform,
  frameDeltaSeconds,
  isSpringAtRest,
  retargetSpring,
  stepSpring,
  type PointerSample,
  type SpringValue,
} from "@/lib/motion";
import { NUC_COURSE_COUNT } from "@/data/courseSource";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  MessageCircle,
  Sparkles,
  Timer,
  TrendingUp,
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
    scripts: organisationJsonLd(),
  }),
  component: Home,
});

// --- Shared card system: one radius / border / padding rhythm, violet+primary tokens only ---
const chip =
  "inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-primary";
const card =
  "min-w-0 break-words rounded-3xl border border-border bg-card p-4 sm:p-6 text-card-foreground shadow-sm";
const primaryBtn =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90";

// --- Landing motion (Debola saved reference 6: GSAP + Lenis + React Bits) ---
// Lenis smooth wheel scroll + GSAP ScrollTrigger reveals, guest landing only.
// Dynamically imported so app routes never pay for it. Inner scroll areas keep
// native scrolling via data-lenis-prevent. Skipped entirely under
// prefers-reduced-motion; touch scrolling stays native (syncTouch off) so
// phones stay fast.
function useLandingMotion() {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;
    const prevScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";

    (async () => {
      try {
        const [{ default: Lenis }, gsapModule, scrollTriggerModule] = await Promise.all([
          import("lenis"),
          import("gsap"),
          import("gsap/ScrollTrigger"),
        ]);
        if (cancelled) return;
        const gsap = gsapModule.default;
        const ScrollTrigger =
          scrollTriggerModule.ScrollTrigger ?? scrollTriggerModule.default;
        gsap.registerPlugin(ScrollTrigger);

        const lenis = new Lenis({
          smoothWheel: true,
          syncTouch: false,
          duration: 1.1,
          prevent: (node: HTMLElement) =>
            !!node.closest('[data-lenis-prevent], [role="dialog"], [role="menu"], [role="listbox"]'),
        });

        const tick = (time: number) => {
          lenis.raf(time * 1000);
        };
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(500, 33);
        lenis.on("scroll", ScrollTrigger.update);

        const ctx = gsap.context(() => {
          // React Bits BlurText spirit (reference 6): hero headline words
          // de-blur and rise in one by one. Text is plain spans in the JSX,
          // so it still reads perfectly if this never runs.
          const heroWords = root.querySelectorAll<HTMLElement>("[data-hero-word]");
          if (heroWords.length) {
            gsap.fromTo(
              heroWords,
              { opacity: 0, y: 26 },
              {
                opacity: 1,
                y: 0,
                duration: 0.9,
                ease: "power3.out",
                stagger: 0.13,
                delay: 0.1,
                clearProps: "opacity,transform",
              },
            );
          }
          // Count-up stats (reference 13-style animated numbers, kept calm):
          // animate from 0 to the real number printed in the markup.
          root.querySelectorAll<HTMLElement>("[data-countup]").forEach((el) => {
            const target = Number(el.dataset.countup);
            if (!Number.isFinite(target)) return;
            const suffix = el.dataset.suffix ?? "";
            const state = { v: 0 };
            gsap.to(state, {
              v: target,
              duration: 1.8,
              ease: "power3.out",
              scrollTrigger: { trigger: el, start: "top 92%", once: true },
              onUpdate: () => {
                el.textContent = `${Math.round(state.v)}${suffix}`;
              },
              onComplete: () => {
                el.textContent = `${target}${suffix}`;
              },
            });
          });
          root.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
            gsap.fromTo(
              el,
              { opacity: 0, y: 24 },
              {
                opacity: 1,
                y: 0,
                duration: 0.7,
                ease: "power3.out",
                scrollTrigger: { trigger: el, start: "top 88%", once: true },
                clearProps: "transform,opacity",
              },
            );
          });
        }, root);

        // React Bits Magnet spirit (reference 6): the primary CTA leans
        // gently toward a fine pointer. Elapsed-time springs now: the lean
        // settles in the same real time at 60Hz and 185Hz, keeps its speed
        // when the pointer reverses, and carries a little pointer momentum
        // into the return. Pointer-fine only, so touch is never affected.
        const disposers: (() => void)[] = [];
        if (window.matchMedia("(pointer: fine)").matches) {
          root.querySelectorAll<HTMLElement>("[data-magnet]").forEach((el) => {
            let posX: SpringValue = { value: 0, velocity: 0 };
            let posY: SpringValue = { value: 0, velocity: 0 };
            let targetX = 0;
            let targetY = 0;
            let raf = 0;
            let lastTs = 0;
            const samples: PointerSample[] = [];
            const atRest = () =>
              isSpringAtRest(posX, targetX, 0.05, 0.05) && isSpringAtRest(posY, targetY, 0.05, 0.05);
            const loop = (ts: number) => {
              raf = 0;
              if (document.hidden) {
                lastTs = 0;
                return;
              }
              if (!lastTs) lastTs = ts;
              const dt = frameDeltaSeconds(ts, lastTs);
              lastTs = ts;
              posX = stepSpring(posX, targetX, dt, { stiffness: 240, dampingRatio: 1 });
              posY = stepSpring(posY, targetY, dt, { stiffness: 240, dampingRatio: 1 });
              if (atRest()) {
                posX = { value: targetX, velocity: 0 };
                posY = { value: targetY, velocity: 0 };
                el.style.transform =
                  targetX === 0 && targetY === 0 ? "" : formatTranslateTransform(posX.value, posY.value);
                lastTs = 0;
                return;
              }
              el.style.transform = formatTranslateTransform(posX.value, posY.value);
              raf = requestAnimationFrame(loop);
            };
            const kick = () => {
              if (!raf) {
                lastTs = 0;
                raf = requestAnimationFrame(loop);
              }
            };
            const move = (e: MouseEvent) => {
              const r = el.getBoundingClientRect();
              if (!r.width || !r.height) return;
              const x = e.clientX - (r.left + r.width / 2);
              const y = e.clientY - (r.top + r.height / 2);
              const mx = Math.max(-40, Math.min(40, x * 0.18));
              const my = Math.max(-34, Math.min(34, y * 0.22));
              samples.push({ timeMs: e.timeStamp, x: e.clientX, y: e.clientY });
              const cutoff = e.timeStamp - 160;
              while (samples.length > 0 && cutoff - samples[0].timeMs > 0) samples.shift();
              posX = retargetSpring(posX, mx);
              posY = retargetSpring(posY, my);
              targetX = mx;
              targetY = my;
              kick();
            };
            const leave = (e: MouseEvent) => {
              const vel = estimatePointerVelocity(samples, e.timeStamp);
              posX = retargetSpring(posX, 0);
              posY = retargetSpring(posY, 0);
              posX = {
                value: posX.value,
                velocity: posX.velocity + Math.max(-120, Math.min(120, vel.x * 0.05)),
              };
              posY = {
                value: posY.value,
                velocity: posY.velocity + Math.max(-100, Math.min(100, vel.y * 0.05)),
              };
              targetX = 0;
              targetY = 0;
              samples.length = 0;
              kick();
            };
            el.addEventListener("mousemove", move);
            el.addEventListener("mouseleave", leave);
            disposers.push(() => {
              el.removeEventListener("mousemove", move);
              el.removeEventListener("mouseleave", leave);
              if (raf) cancelAnimationFrame(raf);
              el.style.transform = "";
            });
          });
        }

        cleanup = () => {
          disposers.forEach((d) => d());
          ctx.revert();
          gsap.ticker.remove(tick);
          lenis.destroy();
        };
        ScrollTrigger.refresh();
      } catch {
        // Motion is progressive enhancement: the page stays usable without it.
      }
    })();

    return () => {
      cancelled = true;
      cleanup?.();
      document.documentElement.style.scrollBehavior = prevScrollBehavior;
    };
  }, []);

  return ref;
}

// --- Featured carousel: accessible, swipeable, 6s autoplay, pause on hover/focus/touch ---
type Slide = {
  icon: typeof Sparkles;
  eyebrow: string;
  title: string;
  body: string;
  to: "/" | "/cbt" | "/quiz" | "/snap" | "/notes-market" | "/scholarships" | "/chat";
  cta: string;
};

function buildSlides(): Slide[] {
  const slides: Slide[] = [
    {
      icon: Timer,
      eyebrow: "New tool",
      title: "JAMB CBT simulator",
      body: "Timed practice with on-screen calculator and answer palette — real exam pressure, instant marking.",
      to: "/cbt",
      cta: "Start CBT",
    },
    {
      icon: ClipboardList,
      eyebrow: "Quizzes live on their own page",
      title: "Quizzes",
      body: "All JAMB / WAEC / NECO and university quizzes in one place — pick a subject and get your score instantly. No quizzes on this homepage.",
      to: "/quiz",
      cta: "Open the quizzes page",
    },
    {
      icon: Camera,
      eyebrow: "Snap-to-solve",
      title: "Photo a question, get steps",
      body: "Snap a maths or physics question and get a step-by-step solution — or type it in chat.",
      to: "/snap",
      cta: "Snap a question",
    },
    {
      icon: BookOpen,
      eyebrow: "Shared across devices",
      title: "Notes marketplace",
      body: "Browse student handouts, buy paid notes securely, and sell your own verified work.",
      to: "/notes-market",
      cta: "Open marketplace",
    },
    {
      icon: GraduationCap,
      eyebrow: "Nigerian + international",
      title: "Scholarship finder",
      body: "Scholarships matched to your course and level, with deadlines and official links.",
      to: "/scholarships",
      cta: "Find scholarships",
    },
  ];
  const theme = getSeasonalTheme();
  if (theme) {
    const s = seasonalContent(theme);
    slides.push({
      icon: Sparkles,
      eyebrow: s.eyebrow,
      title: s.title,
      body: s.body,
      to: "/chat",
      cta: s.cta,
    });
  }
  return slides;
}

function FeaturedCarousel() {
  const slides = buildSlides();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touchPaused, setTouchPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [inView, setInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const viewportRef = useRef<HTMLElement | null>(null);
  const paused = hovered || focused || touchPaused || !inView || reducedMotion;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setReducedMotion(true);
  }, []);

  // Autoplay only while the carousel is actually on screen.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const go = (dir: 1 | -1) =>
    setIndex((i) => (i + dir + slides.length) % slides.length);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [paused, slides.length]);

  useEffect(() => () => {
    if (touchTimer.current) clearTimeout(touchTimer.current);
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    }
  };

  return (
    <section ref={viewportRef} aria-label="Featured tools" data-reveal className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label="Featured tools carousel"
        onKeyDown={onKeyDown}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
        }}
        onTouchStart={(e) => {
          if (touchTimer.current) clearTimeout(touchTimer.current);
          setTouchPaused(true);
          touchX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchX.current !== null) {
            const dx = e.changedTouches[0].clientX - touchX.current;
            if (dx <= -40) go(1);
            else if (dx >= 40) go(-1);
            touchX.current = null;
          }
          if (touchTimer.current) clearTimeout(touchTimer.current);
          touchTimer.current = setTimeout(() => setTouchPaused(false), 5000);
        }}
        className="min-w-0"
      >
        <div className="overflow-hidden rounded-3xl">
          <div
            className="flex transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${index * 100}%)` }}
          >
            {slides.map((s, i) => (
              <div
                key={s.title}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${slides.length}: ${s.title}`}
                aria-hidden={i !== index}
                className="min-w-0 shrink-0 grow-0 basis-full"
              >
                <div className={card + " flex min-h-[196px] flex-col sm:flex-row sm:items-center sm:gap-5"}>
                  <div className="flex items-center gap-3">
                    <span className={chip + " augur-depth-front"}>
                      <s.icon className="h-5 w-5" />
                    </span>
                    <p className="text-sm font-semibold text-primary">
                      {s.eyebrow}
                    </p>
                  </div>
                  <div className="mt-4 min-w-0 flex-1 sm:mt-0">
                    <h3 className="text-xl font-semibold text-foreground sm:text-2xl">{s.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                  </div>
                  <Link to={s.to} className={primaryBtn + " sm:shrink-0"} tabIndex={i === index ? 0 : -1}>
                    {s.cta} <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous slide"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next slide"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <div className="flex items-center gap-2" aria-label="Choose slide">
            {slides.map((s, i) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Go to slide ${i + 1}: ${s.title}`}
                aria-current={i === index ? "true" : undefined}
                onClick={() => setIndex(i)}
                className={
                  i === index
                    ? "h-2.5 w-2.5 rounded-full bg-primary"
                    : "h-2.5 w-2.5 rounded-full bg-border"
                }
              />
            ))}
          </div>
        </div>
        <p aria-live="polite" className="sr-only">
          Slide {index + 1} of {slides.length}: {slides[index].title}
        </p>
      </div>
    </section>
  );
}

// --- Consolidated tools: 5 key cards (Quiz+Exam+CBT, Professor+Buddy, Predictor+CGPA, Notes+Market, Homework+Timetable) ---
const TOOLS = [
  {
    icon: ClipboardList,
    title: "Quizzes",
    body: "Quizzes have their own page — JAMB / WAEC / NECO plus university tests, harder as you climb 100 → 600 level, with instant scores.",
    to: "/quiz" as const,
    cta: "Open the quizzes page",
    more: [
      { label: "University quizzes", to: "/exam" as const },
    ],
  },
  {
    icon: Sparkles,
    title: "Professor & Study Buddy",
    body: "Free uni help plus Professor exam coach. Professor free time: 25 tokens / 4h, then Study Buddy picks up your last question.",
    to: "/chat" as const,
    cta: "Open chat",
    more: [{ label: "Snap-to-solve", to: "/snap" as const }],
  },
  {
    icon: TrendingUp,
    title: "Predictor & Readiness",
    body: "Admission chance, CGPA forecast and quiz performance in one honest Readiness score.",
    to: "/predictor" as const,
    cta: "Check readiness",
    more: [{ label: "CGPA planner", to: "/cgpa" as const }],
  },
  {
    icon: BookOpen,
    title: "Course Notes & Library",
    body: `${NUC_COURSE_COUNT} NUC courses with free notes, plus the student notes marketplace.`,
    to: "/courses" as const,
    cta: "Browse notes",
    more: [{ label: "Notes market", to: "/notes-market" as const }],
  },
  {
    icon: CalendarDays,
    title: "Homework & Timetable",
    body: "Assignments, deadlines and lecture alerts — never miss a submission.",
    to: "/study-plan" as const,
    cta: "Open board",
    more: [{ label: "Timetable", to: "/timetable" as const }],
  },
];

function ConsolidatedTools() {
  return (
    <div className="mt-8 grid min-w-0 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {TOOLS.map((t) => (
        <div key={t.title} data-reveal data-augur-tilt="" className={card + " flex flex-col"}>
          <span className={chip}>
            <t.icon className="h-5 w-5" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-foreground">{t.title}</h3>
          <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{t.body}</p>
          <Link to={t.to} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
            {t.cta} <ArrowRight className="h-4 w-4" />
          </Link>
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-border pt-3">
            {t.more.map((m) => (
              <Link key={m.label} to={m.to} className="text-xs font-semibold text-primary hover:underline">
                {m.label}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function MoreTools() {
  const links = [
    { label: "Snap-to-solve", to: "/snap" as const },
    { label: "Scholarships", to: "/scholarships" as const },
    { label: "Notes market", to: "/notes-market" as const },
    { label: "Campus", to: "/campus" as const },
    { label: "Premium Toolbox", to: "/premium-tools" as const },
    { label: "CBT simulator", to: "/cbt" as const },
    { label: "Timetable", to: "/timetable" as const },
  ];
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">More tools:</span>
      {links.map((l) => (
        <Link
          key={l.label}
          to={l.to}
          className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-muted px-4 py-2 text-sm font-semibold text-primary hover:opacity-90"
        >
          {l.label}
        </Link>
      ))}
    </div>
  );
}

function GuestHome() {
  const motionRef = useLandingMotion();
  return (
    <div ref={motionRef}>
      {/* Hero — guests only */}
      <section className="relative mx-auto max-w-7xl overflow-hidden px-4 sm:px-6 pt-14 pb-10 md:pt-24 md:pb-12">
        {/* Aurora accent: original local build in the React Bits spirit
            (reference 6) - two soft drifting glows behind the hero.
            Decorative only, pointer-events off, stills under reduced motion. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="orb orb-brand orb-float -left-20 -top-20 h-60 w-60 sm:h-72 sm:w-72" />
          <div className="orb orb-accent orb-float-slow -right-16 top-28 h-52 w-52 sm:h-64 sm:w-64" />
        </div>
        <div className="relative mx-auto max-w-3xl text-center" data-reveal data-augur-tilt="">
          <p className="augur-depth-front inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Made for Nigerian students
          </p>
          <h1 className="augur-depth-mid mt-5 text-[clamp(1.95rem,7.5vw,3.6rem)] font-semibold leading-[1.05] tracking-tight text-foreground break-words [text-wrap:balance] md:text-6xl md:leading-tight">
            <span className="split-word" data-hero-word>
              Your
            </span>{" "}
            <span className="split-word" data-hero-word>
              grades,
            </span>{" "}
            <span className="split-word" data-hero-word>
              without
            </span>{" "}
            <span className="split-word shiny-brand-text" data-hero-word>
              the
            </span>{" "}
            <span className="split-word shiny-brand-text" data-hero-word>
              guesswork
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
            Notes scattered across WhatsApp, 11PM panic, no idea if you are
            ready — Augur puts your courses, predictions and homework in one
            calm place.
          </p>
          <div className="mx-auto mt-5 grid max-w-xl gap-2 text-left">
            {[
              "Admission chance in 60 seconds — honest, not a guess",
              `${NUC_COURSE_COUNT} NUC courses with free notes & source links`,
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
              data-magnet
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground hover:opacity-90 sm:w-auto"
            >
              Run prediction in 60 seconds
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/chat"
              data-pop-kind="btn"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-border bg-card px-7 py-3.5 text-sm font-semibold text-foreground hover:bg-muted sm:w-auto"
            >
              <MessageCircle className="h-4 w-4 text-primary" />
              Chat with Study Buddy
            </Link>
          </div>
          <p className="mt-4 text-xs font-medium text-muted-foreground">
            Free to start ·{" "}
            <span data-countup="94" data-suffix="%">
              94%
            </span>{" "}
            prediction accuracy · <span data-countup={NUC_COURSE_COUNT}>{NUC_COURSE_COUNT}</span> NUC courses
          </p>
        </div>
      </section>

      {/* Featured carousel (all visitors) */}
      <FeaturedCarousel />

      {/* Draggable before/after + tap accordion (light reference-1 touches) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2
          data-reveal
          className="text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl"
        >
          Drag to feel the difference
        </h2>
        <p
          data-reveal
          className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base"
        >
          Slide the handle — on your phone too. One side is the scattered, guesswork way; the other
          is Augur.
        </p>
        <div data-reveal className="mt-6">
          <PopDivider courseCount={NUC_COURSE_COUNT} />
        </div>
        <h2
          data-reveal
          className="mt-12 text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl"
        >
          Pick your path
        </h2>
        <p
          data-reveal
          className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base"
        >
          Tap a panel and it opens up.
        </p>
        <div data-reveal className="mt-6">
          <SubjectAccordion />
        </div>
      </section>
      {/* Consolidated tools — 5 key cards */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2 data-reveal className="text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
          Your tools, in one place
        </h2>
        <ConsolidatedTools />
        <MoreTools />
      </section>

      {/* Profile + final CTA merged — 6th key card (3 steps inline, no extra cards) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <div data-reveal className={card + " md:p-8"}>
          <div className="flex flex-col items-start gap-4 md:flex-row md:items-center">
            <div className={chip}>
              <UserRound className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-2xl font-semibold text-foreground">Ready in about 3 minutes</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Finish your profile in 2 minutes — photo, @username, university &amp; department — so classmates can find you on Campus. Then pick courses, predict, practise and watch your readiness climb. Free to start, no card required.
              </p>
              <ol className="mt-3 space-y-1 text-sm text-muted-foreground">
                <li>1 · Pick university &amp; courses</li>
                <li>2 · Predict &amp; practise</li>
                <li>3 · Watch readiness climb</li>
              </ol>
            </div>
            <div className="flex flex-col items-stretch gap-2 sm:flex-row md:flex-col">
              <Link to="/auth" className={primaryBtn}>
                Sign up &amp; set up profile <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/pricing"
                data-pop-kind="btn"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-background px-5 py-3 text-sm font-semibold text-foreground hover:bg-muted"
              >
                See plans
              </Link>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}

function DashboardHome() {
  const [claimOpen, setClaimOpen] = useState(false);

  useEffect(() => {
    setClaimOpen(new URLSearchParams(window.location.search).get("claim") === "hard");
  }, []);

  if (claimOpen) {
    return <QuestRewardClaim onClose={() => { setClaimOpen(false); window.history.replaceState(null, "", "/"); }} />;
  }

  return (
    <>
      {/* Greeting tab — signed-in only (full greeting preserved) */}
      <WelcomeBack />

      {/* Quests sit directly under the greeting, by design, for daily engagement. */}
      <QuestsCard />

      {/* Continue — what to do next, what you missed (personalized, kept working) */}
      <DashboardContinue />

      {/* Consolidated tools — 5 key cards (merges Quiz/Exam/CBT, Professor/Buddy, Predictor/CGPA, Notes/Market, Homework/Timetable) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16 md:pb-20">
        <h2 className="text-[clamp(1.55rem,5.2vw,2.25rem)] font-semibold text-foreground break-words md:text-4xl">
          Quick tools
        </h2>
        <ConsolidatedTools />
        <MoreTools />
        <p className="mt-6 text-center text-sm text-muted-foreground">
          94% accuracy · {NUC_COURSE_COUNT} NUC courses · Study Buddy free 20/day
        </p>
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
          <div className={card}>
            <p className="text-base font-semibold text-foreground">Your dashboard hit a snag — showing a safe fallback.</p>
            <p className="mt-1 text-sm text-muted-foreground">Your notes, chat and homework are still safe. Tap below to keep going.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/courses" className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Course notes</Link>
              <Link to="/chat" className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground">Chat</Link>
              <Link to="/study-plan" className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Homework</Link>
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
        <div className="animate-pulse rounded-3xl border border-border bg-card p-6">
          <div className="h-11 w-11 rounded-2xl bg-muted" />
          <div className="mt-3 h-4 w-24 rounded bg-muted" />
          <div className="mt-2 h-3 w-32 rounded bg-muted" />
        </div>
        <div className="mt-3 grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0,1,2,3,4].map(i => <div key={i} className="animate-pulse rounded-3xl border border-border bg-card p-6"><div className="h-11 w-11 rounded-2xl bg-muted" /><div className="mt-3 h-4 w-24 rounded bg-muted" /><div className="mt-2 h-3 w-32 rounded bg-muted" /></div>)}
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
      <main className="w-full min-w-0 max-w-full overflow-x-hidden">
        {loading ? <HomeSkeleton /> : isAuthed ? <DashboardBoundary><DashboardHome /></DashboardBoundary> : <GuestHome />}
      </main>
      <SiteFooter />
    </div>
  );
}
