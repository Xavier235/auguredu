import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { frameDeltaSeconds, isSpringAtRest, retargetSpring, stepSpring, type SpringValue } from "@/lib/motion";

/* ------------------------------------------------------------------ */
/* Hero — immersive + prompt STRUCTURE (SpaceEdu spec, Augur brand):
   --u-scaled layered glows over the existing dark background, floating
   prediction cards with subtle parallax + float, masked entrance
   reveals, eyebrow + huge headline + short rule + lede + glossy white
   pill CTA, scroll cue; tiers A/B/C. No planet rotation, no cyan hex,
   no Prata/Hanken/Poppins — Augur fonts + brand primary kept.       */
/* ------------------------------------------------------------------ */

export function SpaceHero() {
  const [entered, setEntered] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const cardsRef = useRef<Array<HTMLElement | null>>([]);
  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => setEntered(true)),
    );
    return () => cancelAnimationFrame(id);
  }, []);

  // Subtle pointer parallax with a gentle 3D lean on the floating cards.
  // Elapsed-time springs: the lean takes the same real time on a 60Hz
  // phone and a 185Hz phone, keeps its speed when the pointer reverses,
  // and the loop only runs while the hero is on screen and moving.
  useEffect(() => {
    if (reduced || typeof window === "undefined") return;
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const section = sectionRef.current;
    if (!section) return;
    let raf = 0;
    let lastTs = 0;
    let visible = true;
    let tx = 0;
    let ty = 0;
    let sx: SpringValue = { value: 0, velocity: 0 };
    let sy: SpringValue = { value: 0, velocity: 0 };
    const apply = () => {
      cardsRef.current.forEach((card, i) => {
        if (!card) return;
        const depth = i === 0 ? 14 : -18;
        const x = sx.value * depth;
        const y = sy.value * depth;
        const rx = (-sy.value * 8).toFixed(2);
        const ry = (sx.value * 8).toFixed(2);
        card.style.transform =
          "perspective(900px) translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0px) rotateX(" + rx + "deg) rotateY(" + ry + "deg)";
        card.style.willChange = "transform";
      });
    };
    const atRest = () =>
      isSpringAtRest(sx, tx, 0.0005, 0.0005) && isSpringAtRest(sy, ty, 0.0005, 0.0005);
    const loop = (ts: number) => {
      raf = 0;
      if (!visible || document.hidden) {
        lastTs = 0;
        return;
      }
      if (!lastTs) lastTs = ts;
      const dt = frameDeltaSeconds(ts, lastTs);
      lastTs = ts;
      sx = stepSpring(sx, tx, dt, { stiffness: 120, dampingRatio: 1 });
      sy = stepSpring(sy, ty, dt, { stiffness: 120, dampingRatio: 1 });
      if (atRest()) {
        sx = { value: tx, velocity: 0 };
        sy = { value: ty, velocity: 0 };
        apply();
        cardsRef.current.forEach((card) => {
          if (card) card.style.willChange = "";
        });
        lastTs = 0;
        return;
      }
      apply();
      raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf) {
        lastTs = 0;
        raf = requestAnimationFrame(loop);
      }
    };
    const onMove = (e: PointerEvent) => {
      const nextX = e.clientX / window.innerWidth - 0.5;
      const nextY = e.clientY / window.innerHeight - 0.5;
      sx = retargetSpring(sx, nextX);
      sy = retargetSpring(sy, nextY);
      tx = nextX;
      ty = nextY;
      kick();
    };
    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) kick();
    });
    observer.observe(section);
    section.addEventListener("pointermove", onMove);
    kick();
    return () => {
      observer.disconnect();
      section.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
      cardsRef.current.forEach((card) => {
        if (!card) return;
        card.style.transform = "";
        card.style.willChange = "";
      });
    };
  }, [reduced]);

  const onScroll = () => {
    document
      .getElementById("space-hero-next")
      ?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };

  return (
    <section
      ref={sectionRef}
      aria-label="AugurEdu hero"
      className="relative overflow-hidden bg-background text-foreground"
    >
      {/* Layered brand glows + grid (existing dark theme) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0 opacity-50"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.045) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
            maskImage:
              "radial-gradient(ellipse 90% 70% at 50% 0%, #000 30%, transparent 75%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 90% 70% at 50% 0%, #000 30%, transparent 75%)",
          }}
        />
        <div
          className="absolute -left-60 -top-64 h-[720px] w-[720px] rounded-full"
          style={{ background: "radial-gradient(circle, oklch(0.60 0.20 195 / .26), transparent 62%)" }}
        />
        <div
          className="absolute -right-72 -top-56 h-[820px] w-[820px] rounded-full"
          style={{ background: "radial-gradient(circle, oklch(0.58 0.20 275 / .24), transparent 62%)" }}
        />
        <div
          className="absolute left-1/2 top-[520px] h-[680px] w-[680px] -translate-x-1/2 rounded-full"
          style={{ background: "radial-gradient(circle, oklch(0.55 0.18 330 / .10), transparent 62%)" }}
        />
      </div>

      <div className="relative z-[3] mx-auto flex min-h-[calc(100svh_-_76px)] w-full max-w-5xl flex-col items-center justify-center px-4 sm:px-6 pb-28 pt-24 text-center md:pt-28">
        <div className={`ent-mask ${entered ? "is-in" : ""}`}>
          <span className="ent-line space-eyebrow">PREDICT · ELEVATE</span>
        </div>

        <h1 className="ent-mask mt-4 md:mt-6">
          <span
            className={`ent-line space-title text-[13vw] leading-[1.02] md:text-[96px] ${
              entered ? "is-in" : ""
            }`}
          >
            Predict the academic future you&apos;re actually building.
          </span>
        </h1>

        <div className="mt-5 md:mt-6" aria-hidden="true">
          <span className="space-rule space-rule-center" />
        </div>

        <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground md:mt-6 md:text-lg">
          Augur reads your habits, scores, and ambitions — and tells you, with cold clarity, where
          you&apos;re headed and what to change.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3 md:mt-12">
          <Link
            to="/predictor"
            className="pill-glossy min-h-11 px-10 py-4 text-[15px] md:px-14 md:py-5 md:text-base"
          >
            GET STARTED
          </Link>
          <Link
            to="/how-it-works"
            className="inline-flex min-h-11 items-center rounded-full border border-border px-7 py-3.5 text-sm font-medium text-foreground transition-colors hover:bg-surface"
          >
            How it works &amp; FAQ
          </Link>
        </div>

        <p className="mt-8 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-muted-foreground">
          {["JAMB", "WAEC", "NECO", "University courses"].map((t) => (
            <span
              key={t}
              className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-primary"
            >
              Learn {t}
            </span>
          ))}
        </p>

        {/* Floating prediction cards (pointer parallax + CSS float) */}
        <aside
          ref={(el) => {
            cardsRef.current[0] = el;
          }}
          className="float-card fc-adm hidden md:block"
          aria-hidden="true"
        >
          <div className="k">Admission</div>
          <div className="v">
            87% · <em>High</em>
          </div>
        </aside>
        <aside
          ref={(el) => {
            cardsRef.current[1] = el;
          }}
          className="float-card fc-cgpa hidden md:block"
          aria-hidden="true"
        >
          <div className="k">CGPA Forecast</div>
          <div className="v">4.21 / 5.0</div>
        </aside>
      </div>

      <button
        type="button"
        aria-label="Scroll to next section"
        onClick={onScroll}
        className="absolute bottom-8 left-1/2 z-[4] flex h-16 w-16 min-h-11 min-w-11 -translate-x-1/2 items-center justify-center rounded-full border border-border/60 bg-surface/70 md:bottom-[68px] md:h-24 md:w-24"
        style={{ backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
      >
        <svg viewBox="0 0 26 33" fill="none" aria-hidden="true" className="h-[25px] w-[20px]">
          <path
            d="M13 1.5 V31.5 M1.9 20.4 L13 31.5 L24.1 20.4"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
        </svg>
      </button>
    </section>
  );
}
