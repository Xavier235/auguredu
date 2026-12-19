import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";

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

    function onMagnetMove(this: HTMLElement, e: PointerEvent) {
      const r = this.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
      const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
      const mx = Math.max(-1, Math.min(1, dx)) * 10;
      const my = Math.max(-1, Math.min(1, dy)) * 7;
      this.style.transform = "translate(" + mx.toFixed(1) + "px," + my.toFixed(1) + "px)";
    }
    function onMagnetLeave(this: HTMLElement) {
      this.style.transform = "";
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
            el.addEventListener("pointermove", onMagnetMove);
            el.addEventListener("pointerleave", onMagnetLeave);
            cleanups.push(() => {
              el.removeEventListener("pointermove", onMagnetMove);
              el.removeEventListener("pointerleave", onMagnetLeave);
            });
          }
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
