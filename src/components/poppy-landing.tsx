import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Timer,
  TrendingUp,
} from "lucide-react";

// Lightweight reference-1 touches, rebuilt phone-first: a draggable
// before/after divider (gentle auto-sway until first touch, then yours)
// and a tap accordion for the five headline paths. Both are plain React
// state, so they work with touch, mouse and keyboard, and still under
// reduced motion (no sway, instant panel swap, CSS kills transitions).
export function PopDivider({ courseCount }: { courseCount: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const touched = useRef(false);
  const [split, setSplit] = useState(58);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let visible = false;
    let lastSplit = 58;
    const start = performance.now();
    const tick = (now: number) => {
      // Once the user takes the divider, the sway loop ends for good.
      if (touched.current) {
        raf = 0;
        return;
      }
      if (!visible) {
        raf = 0;
        return;
      }
      const t = (now - start) / 1000;
      const next = 50 + Math.sin(t * 0.7) * 18;
      // Only re-render on a visible step, not every animation frame.
      if (Math.abs(next - lastSplit) > 0.05) {
        lastSplit = next;
        setSplit(next);
      }
      raf = requestAnimationFrame(tick);
    };
    const el = ref.current;
    if (!el) {
      visible = true;
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }
    // Visibility gate replaces the old per-frame rect read: the loop
    // only starts while the divider is actually on screen.
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !raf && !touched.current) {
          raf = requestAnimationFrame(tick);
        } else if (!visible && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  function move(clientX: number) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    touched.current = true;
    const pct = ((clientX - r.left) / r.width) * 100;
    setSplit(Math.max(6, Math.min(94, pct)));
  }

  const before = [
    "Notes scattered across WhatsApp",
    "11PM panic, no idea if you're ready",
    "Guessing your admission chances",
  ];
  const after = [
    "Courses, predictions and homework in one calm place",
    "Admission chance in 60 seconds — honest, not a guess",
    `${courseCount} NUC courses with free notes and source links`,
  ];

  return (
    <div
      ref={ref}
      tabIndex={0}
      role="slider"
      aria-label="Drag to compare learning without Augur and with Augur"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(split)}
      className="pop-divider h-72 cursor-ew-resize border border-border shadow-sm focus-visible:outline-none"
      style={{ "--pop-split": split + "%" } as CSSProperties}
      onPointerDown={(e) => move(e.clientX)}
      onPointerMove={(e) => {
        if (e.buttons) move(e.clientX);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          touched.current = true;
          setSplit((v) => Math.max(6, v - 8));
        }
        if (e.key === "ArrowRight") {
          touched.current = true;
          setSplit((v) => Math.min(94, v + 8));
        }
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-primary/10 p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">With Augur</p>
        <ul className="mt-4 space-y-3">
          {after.map((line) => (
            <li
              key={line}
              className="flex items-start gap-2.5 text-sm font-medium text-foreground sm:text-base"
            >
              <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
      <div
        className="pointer-events-none absolute inset-0 bg-card p-6 sm:p-8"
        style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
      >
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-destructive">
          Without Augur
        </p>
        <ul className="mt-4 space-y-3">
          {before.map((line) => (
            <li
              key={line}
              className="flex items-start gap-2.5 text-sm font-medium text-muted-foreground sm:text-base"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-destructive/15 text-xs font-bold text-destructive">
                !
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="pop-divider-handle" aria-hidden="true">
        <span className="pop-divider-knob">
          <ChevronLeft className="h-5 w-5" />
          <ChevronRight className="h-5 w-5" />
        </span>
      </div>
    </div>
  );
}

export function SubjectAccordion() {
  const [active, setActive] = useState(0);
  const subjects = [
    {
      icon: ClipboardList,
      title: "JAMB",
      body: "Free JAMB quiz practice by department — brand-new questions in the same style.",
    },
    {
      icon: BookOpen,
      title: "WAEC",
      body: "WAEC practice sets, shuffled so no two runs feel the same.",
    },
    {
      icon: Timer,
      title: "NECO",
      body: "NECO sets with instant marking, so you see weak spots fast.",
    },
    {
      icon: TrendingUp,
      title: "CGPA",
      body: "Forecast your CGPA trajectory and what actually moves it.",
    },
    {
      icon: GraduationCap,
      title: "Predictor",
      body: "Admission chance in 60 seconds — honest, not a guess.",
    },
  ];
  return (
    <div className="pop-accordion h-56">
      {subjects.map((s, i) => {
        const Icon = s.icon;
        const isActive = active === i;
        return (
          <button
            key={s.title}
            type="button"
            onClick={() => setActive(i)}
            aria-pressed={isActive}
            className={
              "pop-panel rounded-3xl border bg-card p-4 text-card-foreground shadow-sm " +
              (isActive ? "pop-active border-primary/60" : "border-border")
            }
          >
            <span className="pop-panel-title flex items-center gap-2 font-display text-base font-bold">
              <Icon className="h-5 w-5 shrink-0 text-primary" />
              {s.title}
            </span>
            <span className="pop-panel-body mt-3 block text-sm leading-relaxed text-muted-foreground">
              {s.body}
            </span>
          </button>
        );
      })}
    </div>
  );
}
