import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import {
  RESTING_TILT,
  estimatePointerVelocity,
  formatTiltTransform,
  formatTranslateTransform,
  frameDeltaSeconds,
  isSpringAtRest,
  resolveTiltTarget,
  retargetSpring,
  stepSpring,
  tiltLightCssVars,
  tiltTargetFromPointer,
  tiltTargetFromViewport,
  type PointerSample,
  type SpringValue,
} from "@/lib/motion";

/**
 * Site-wide poppy effects (saved references 2, 4, 5, 6, 13). CSS in
 * styles.css (.pop-*): staggered reveals, looping CTA sheen, touch tap
 * ripples, pointer-fine magnet, data-pop-count count-ups. No JS = plain
 * site; reduced motion = static. Chat panes are left alone, and
 * [data-reveal] GSAP zones get no reveal/card tags (so existing motion
 * never fights this layer) — but their CTAs still get the looping sheen,
 * which animates background only and works on touch.
 */
export function PoppyFx() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      document.documentElement.classList.add("pop-reduced");
      return;
    }
    const finePointer = window.matchMedia("(pointer: fine)").matches;

    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          revealObserver.unobserve(el);
          const parsed = Number.parseInt(el.style.getPropertyValue("--pop-delay") || "0", 10);
          const delay = Number.isNaN(parsed) ? 0 : parsed;
          el.classList.add("pop-in");
          window.setTimeout(() => {
            el.classList.remove("pop-reveal", "pop-in");
            el.classList.add("pop-done");
          }, 850 + delay);
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -4% 0px" },
    );

    const countObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          countObserver.unobserve(el);
          runCount(el);
        }
      },
      { threshold: 0.4 },
    );

    function runCount(el: HTMLElement) {
      const raw = (el.dataset.popFinal || el.textContent || "").trim();
      const match = raw.match(/^([^\d]*)([\d][\d,]*)(\D*)$/);
      if (!match) return;
      const target = Number.parseInt(match[2].replace(/,/g, ""), 10);
      if (!target) return;
      const hasComma = match[2].includes(",");
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min((now - start) / 1000, 1);
        const value = Math.round(target * (1 - Math.pow(1 - p, 3)));
        el.textContent =
          match[1] + (hasComma ? value.toLocaleString("en-NG") : String(value)) + match[3];
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }

    function inNoPopZone(el: Element) {
      return !!el.closest("[data-no-pop], .chat-scroll");
    }

    function excluded(el: Element) {
      return inNoPopZone(el) || !!el.closest("[data-reveal]");
    }

    function tagReveal(el: HTMLElement, index: number) {
      if (el.dataset.popTagged || excluded(el)) return;
      el.dataset.popTagged = "1";
      el.classList.add("pop-reveal");
      el.style.setProperty("--pop-delay", String(Math.min(index * 70, 350)) + "ms");
      revealObserver.observe(el);
    }

    const cleanups: Array<() => void> = [];

    function attachMagnet(el: HTMLElement) {
      let posX: SpringValue = { value: 0, velocity: 0 };
      let posY: SpringValue = { value: 0, velocity: 0 };
      let targetX = 0;
      let targetY = 0;
      let raf = 0;
      let lastTs = 0;
      const samples: PointerSample[] = [];
      const prevTransition = el.style.transition;
      // JS springs own the transform now; keep only shadow/opacity CSS.
      el.style.transition = "box-shadow 0.3s ease, opacity 0.2s ease";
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
        posX = stepSpring(posX, targetX, dt, { stiffness: 260, dampingRatio: 1 });
        posY = stepSpring(posY, targetY, dt, { stiffness: 260, dampingRatio: 1 });
        if (atRest()) {
          posX = { value: targetX, velocity: 0 };
          posY = { value: targetY, velocity: 0 };
          el.style.transform =
            targetX === 0 && targetY === 0 ? "" : formatTranslateTransform(posX.value, posY.value);
          el.style.willChange = "";
          lastTs = 0;
          return;
        }
        el.style.willChange = "transform";
        el.style.transform = formatTranslateTransform(posX.value, posY.value);
        raf = requestAnimationFrame(loop);
      };
      const kick = () => {
        if (!raf) {
          lastTs = 0;
          raf = requestAnimationFrame(loop);
        }
      };
      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
        const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        const mx = Math.max(-1, Math.min(1, dx)) * 10;
        const my = Math.max(-1, Math.min(1, dy)) * 7;
        samples.push({ timeMs: e.timeStamp, x: e.clientX, y: e.clientY });
        const cutoff = e.timeStamp - 160;
        while (samples.length > 0 && cutoff - samples[0].timeMs > 0) samples.shift();
        posX = retargetSpring(posX, mx);
        posY = retargetSpring(posY, my);
        targetX = mx;
        targetY = my;
        kick();
      };
      const onLeave = (e: PointerEvent) => {
        const vel = estimatePointerVelocity(samples, e.timeStamp);
        posX = retargetSpring(posX, 0);
        posY = retargetSpring(posY, 0);
        posX = {
          value: posX.value,
          velocity: posX.velocity + Math.max(-140, Math.min(140, vel.x * 0.06)),
        };
        posY = {
          value: posY.value,
          velocity: posY.velocity + Math.max(-110, Math.min(110, vel.y * 0.06)),
        };
        targetX = 0;
        targetY = 0;
        samples.length = 0;
        kick();
      };
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerleave", onLeave);
      cleanups.push(() => {
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerleave", onLeave);
        if (raf) cancelAnimationFrame(raf);
        el.style.transform = "";
        el.style.transition = prevTransition;
        el.style.willChange = "";
      });
    }

    // Live 3D tilt for marked surfaces. 21 Dec fix (Debola: "I can't see
    // any 3D effects on the home screen"): the old version was flat at rest
    // and only tilted while a finger/mouse was pressed, springing flat the
    // instant it lifted or a scroll cancelled the touch — so on a phone it
    // was effectively invisible. Now: CSS gives a resting lean + layered
    // shadow (see styles.css), JS adds scroll-linked lean while simply
    // scrolling, and pointer/touch tilt is capped calmer (6deg) and settles
    // back to the scroll/resting pose — never flat. All handlers passive,
    // so scroll and taps are never blocked.
    function attachTilt(el: HTMLElement) {
      if (el.dataset.augurTiltInit) return;
      el.dataset.augurTiltInit = "1";
      let rotX: SpringValue = { value: 0, velocity: 0 };
      let rotY: SpringValue = { value: 0, velocity: 0 };
      let targetX = RESTING_TILT.rotateX;
      let targetY = RESTING_TILT.rotateY;
      let raf = 0;
      let lastTs = 0;
      let visible = false;
      let pressing = false;
      const samples: PointerSample[] = [];
      const paintLight = () => {
        const vars = tiltLightCssVars({ rotateX: rotX.value, rotateY: rotY.value });
        for (const [name, value] of Object.entries(vars)) el.style.setProperty(name, value);
      };
      const paint = () => {
        const rz = Math.max(-2, Math.min(2, -rotY.value * 0.18));
        el.style.transform = formatTiltTransform({
          rotateX: rotX.value,
          rotateY: rotY.value,
          rotateZ: rz,
        });
        paintLight();
      };
      const atRest = () =>
        isSpringAtRest(rotX, targetX, 0.01, 0.01) && isSpringAtRest(rotY, targetY, 0.01, 0.01);
      const isRestingTarget = () =>
        Math.abs(targetX - RESTING_TILT.rotateX) < 0.01 && Math.abs(targetY - RESTING_TILT.rotateY) < 0.01;
      const loop = (ts: number) => {
        raf = 0;
        if (!visible || document.hidden) {
          lastTs = 0;
          return;
        }
        if (!lastTs) lastTs = ts;
        const dt = frameDeltaSeconds(ts, lastTs);
        lastTs = ts;
        // G2 physics: slightly under-damped springs overshoot and settle
        // like a real card catching momentum, instead of stopping dead.
        rotX = stepSpring(rotX, targetX, dt, { stiffness: 220, dampingRatio: 0.72 });
        rotY = stepSpring(rotY, targetY, dt, { stiffness: 220, dampingRatio: 0.72 });
        if (atRest()) {
          rotX = { value: targetX, velocity: 0 };
          rotY = { value: targetY, velocity: 0 };
          paintLight();
          if (isRestingTarget()) {
            // Clearing the inline transform hands back to the CSS resting
            // pose (same lean + layered shadow), which also survives any
            // GSAP reveal clearProps on the same element.
            el.style.transform = "";
          } else {
            paint();
          }
          el.style.willChange = "";
          lastTs = 0;
          return;
        }
        el.style.willChange = "transform";
        paint();
        raf = requestAnimationFrame(loop);
      };
      const kick = () => {
        if (!raf) {
          lastTs = 0;
          raf = requestAnimationFrame(loop);
        }
      };
      const setTarget = (next: { rotateX: number; rotateY: number }) => {
        const resolved = resolveTiltTarget(next, reduced);
        rotX = retargetSpring(rotX, resolved.rotateX);
        rotY = retargetSpring(rotY, resolved.rotateY);
        targetX = resolved.rotateX;
        targetY = resolved.rotateY;
        kick();
      };
      const scrollTarget = () =>
        tiltTargetFromViewport(el.getBoundingClientRect(), window.innerHeight, 2.5);
      // Back to the live scroll/resting pose — never flat.
      const resetTarget = () => setTarget(scrollTarget());
      const trackPointer = (e: PointerEvent) => {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        samples.push({ timeMs: e.timeStamp, x: e.clientX, y: e.clientY });
        const cutoff = e.timeStamp - 160;
        while (samples.length > 0 && cutoff - samples[0].timeMs > 0) samples.shift();
        setTarget(tiltTargetFromPointer(e.clientX, e.clientY, rect, 6));
      };
      // Released finger/engine keeps its speed into the rotation: pointer
      // velocity becomes spring velocity, then the card settles back to
      // the resting lean (never flat) on its own. Clamped, passive.
      const fling = (e: PointerEvent) => {
        const vel = estimatePointerVelocity(samples, e.timeStamp);
        rotY = {
          value: rotY.value,
          velocity: rotY.velocity + Math.max(-18, Math.min(18, vel.x * 0.018)),
        };
        rotX = {
          value: rotX.value,
          velocity: rotX.velocity + Math.max(-18, Math.min(18, -vel.y * 0.018)),
        };
        samples.length = 0;
      };
      const onMove = (e: PointerEvent) => {
        const fineKind = e.pointerType === "mouse" || e.pointerType === "pen";
        if (fineKind) {
          if (!finePointer) return;
        } else if (!pressing) {
          return;
        }
        trackPointer(e);
      };
      const onDown = (e: PointerEvent) => {
        pressing = true;
        trackPointer(e);
      };
      const onUp = (e: PointerEvent) => {
        pressing = false;
        fling(e);
        resetTarget();
      };
      const onLeave = (e: PointerEvent) => {
        pressing = false;
        fling(e);
        resetTarget();
      };
      const onScroll = () => {
        if (pressing) return;
        setTarget(scrollTarget());
      };
      const observer = new IntersectionObserver(
        (entries) => {
          visible = entries.some((entry) => entry.isIntersecting);
          if (!visible) {
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
            lastTs = 0;
            return;
          }
          if (!pressing) setTarget(scrollTarget());
          else kick();
        },
        { threshold: 0.05 },
      );
      observer.observe(el);
      el.addEventListener("pointermove", onMove, { passive: true });
      el.addEventListener("pointerdown", onDown, { passive: true });
      el.addEventListener("pointerup", onUp, { passive: true });
      el.addEventListener("pointercancel", onUp, { passive: true });
      el.addEventListener("pointerleave", onLeave, { passive: true });
      window.addEventListener("scroll", onScroll, { passive: true });
      cleanups.push(() => {
        observer.disconnect();
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerdown", onDown);
        el.removeEventListener("pointerup", onUp);
        el.removeEventListener("pointercancel", onUp);
        el.removeEventListener("pointerleave", onLeave);
        window.removeEventListener("scroll", onScroll);
        if (raf) cancelAnimationFrame(raf);
        el.style.transform = "";
        el.style.willChange = "";
        for (const name of Object.keys(tiltLightCssVars(RESTING_TILT))) {
          el.style.removeProperty(name);
        }
      });
    }

    function scan() {
      const mains = document.querySelectorAll("main");
      let revealIndex = 0;
      mains.forEach((main) => {
        main.querySelectorAll<HTMLElement>("h1, h2").forEach((h) => {
          tagReveal(h, revealIndex++);
        });
        // Reads first, writes after: collecting every rect before any
        // class change avoids interleaved read/write layout thrash on
        // large pages (same selection outcome as before).
        const candidates: HTMLElement[] = [];
        main.querySelectorAll<HTMLElement>("div, section, article, li").forEach((el) => {
          if (el.dataset.popTagged || excluded(el)) return;
          const cls = typeof el.className === "string" ? el.className : "";
          if (!/rounded-(xl|2xl|3xl)/.test(cls)) return;
          if (!/(^|\s)(border|glass|shadow)/.test(cls) && !cls.includes("glass")) return;
          candidates.push(el);
        });
        const mainWidth = main.getBoundingClientRect().width;
        const survivors: HTMLElement[] = [];
        for (const el of candidates) {
          const rect = el.getBoundingClientRect();
          if (rect.width < 140 || rect.height < 64) continue;
          if (rect.width > mainWidth * 0.97 && rect.height > 420) continue;
          const nested = el.querySelectorAll(
            ":scope div[class*='rounded-2xl'], :scope div[class*='rounded-3xl'], :scope section[class*='rounded-2xl'], :scope section[class*='rounded-3xl']",
          ).length;
          if (nested >= 3) continue;
          if (!el.querySelector("h1, h2, h3, h4, button, a")) continue;
          survivors.push(el);
        }
        for (const el of survivors) {
          el.classList.add("pop-card");
          tagReveal(el, revealIndex++);
        }
        main.querySelectorAll<HTMLElement>("a, button").forEach((el) => {
          if (el.dataset.popCta || inNoPopZone(el)) return;
          const cls = typeof el.className === "string" ? el.className : "";
          const isPill = cls.includes("pill-glossy");
          const isPrimary = cls.includes("bg-primary") || cls.includes("btn-futur");
          // Author opts in with data-pop-kind="btn"; never reuse the
          // data-pop-cta attribute here — it is this scanner's done-flag.
          const popKind = el.getAttribute("data-pop-kind");
          if (!isPrimary && !isPill && !popKind) return;
          const label = (el.textContent || "").trim();
          if (el.tagName !== "A" && label.length < 3) return;
          const asBtn = isPill || popKind === "btn";
          el.dataset.popCta = "1";
          el.classList.add(asBtn ? "pop-btn" : "pop-cta");
          if (!asBtn && finePointer && !el.hasAttribute("data-magnet")) {
            attachMagnet(el);
          }
        });
        main.querySelectorAll<HTMLElement>("[data-augur-tilt]").forEach((el) => {
          if (inNoPopZone(el)) return;
          attachTilt(el);
        });
        main.querySelectorAll<HTMLElement>("[data-pop-count]").forEach((el) => {
          if (el.dataset.popCountInit) return;
          el.dataset.popCountInit = "1";
          el.dataset.popFinal = (el.textContent || "").trim();
          countObserver.observe(el);
        });
      });
    }

    function onPointerDown(e: PointerEvent) {
      const target = e.target as HTMLElement | null;
      const el = target?.closest?.(".pop-cta, .pop-btn") as HTMLElement | null;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ripple = document.createElement("span");
      ripple.className = "pop-ripple";
      ripple.style.width = "130px";
      ripple.style.height = "130px";
      ripple.style.left = String(e.clientX - rect.left) + "px";
      ripple.style.top = String(e.clientY - rect.top) + "px";
      el.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 600);
    }
    document.addEventListener("pointerdown", onPointerDown, { passive: true });

    let scanTimer = 0;
    const mutation = new MutationObserver((records) => {
      // Skip rescans for churn that never needs tagging: chat streaming
      // inside .chat-scroll/[data-no-pop], and our own tap ripples.
      const relevant = records.some((record) => {
        const target = record.target;
        if (target.nodeType !== 1) return true;
        const el = target as Element;
        if (el.closest?.("[data-no-pop], .chat-scroll")) return false;
        const added = Array.from(record.addedNodes);
        if (
          added.length > 0 &&
          added.every(
            (node) => node.nodeType === 1 && (node as Element).classList?.contains("pop-ripple"),
          )
        )
          return false;
        return true;
      });
      if (!relevant) return;
      window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(scan, 300);
    });

    scan();
    mutation.observe(document.body, { childList: true, subtree: true });

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      revealObserver.disconnect();
      countObserver.disconnect();
      mutation.disconnect();
      window.clearTimeout(scanTimer);
      cleanups.forEach((fn) => fn());
    };
  }, [pathname]);

  return null;
}
