import { useCallback, useEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import "./app-splash.css";
import { getSeasonalTheme } from "@/lib/seasonal";

type Phase = "show" | "fade" | "done";
type Variant = "initial" | "nav";

export function AppSplash() {
  const locationKey = useRouterState({ select: (state) => state.location.pathname });
  const [phase, setPhase] = useState<Phase>("show");
  const [variant, setVariant] = useState<Variant>("initial");
  const phaseRef = useRef<Phase>("show");
  const lastPathRef = useRef<string | null>(null);
  const lastShownRef = useRef(0);
  const hiddenAtRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  const schedule = useCallback(
    (nextVariant: Variant, showMs: number, fadeMs: number) => {
      clearTimers();
      lastShownRef.current = Date.now();
      setVariant(nextVariant);
      phaseRef.current = "show";
      setPhase("show");
      timersRef.current = [
        window.setTimeout(() => {
          phaseRef.current = "fade";
          setPhase("fade");
        }, showMs),
        window.setTimeout(() => {
          phaseRef.current = "done";
          setPhase("done");
        }, showMs + fadeMs),
      ];
    },
    [clearTimers],
  );

  const triggerNav = useCallback(() => {
    const now = Date.now();
    if (phaseRef.current === "show" && now - lastShownRef.current < 900) return;
    if (now - lastShownRef.current < 1400) return;
    schedule("nav", 320, 220);
  }, [schedule]);

  useEffect(() => {
    // Initial installed-app startup splash: the star shines while the app boots,
    // then the overlay fades/scales out well under the ~1.2s budget.
    schedule("initial", 620, 320);
    return clearTimers;
  }, [schedule]);

  useEffect(() => {
    if (lastPathRef.current !== null && locationKey !== lastPathRef.current) {
      triggerNav();
    }
    lastPathRef.current = locationKey;
  }, [locationKey, triggerNav]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
        return;
      }
      if (hiddenAtRef.current && Date.now() - hiddenAtRef.current > 1000) {
        triggerNav();
      }
      hiddenAtRef.current = 0;
    };

    const onBlur = () => {
      hiddenAtRef.current = Date.now();
    };

    const onFocus = () => {
      if (hiddenAtRef.current && Date.now() - hiddenAtRef.current > 1500) {
        triggerNav();
      }
      hiddenAtRef.current = 0;
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [triggerNav]);

  if (phase === "done") return null;

  const isFading = phase === "fade";

  return (
    <div
      data-testid="app-splash"
      aria-hidden="true"
      className={`app-splash app-splash--${variant} ${getSeasonalTheme() ? "app-splash--festive" : ""} ${isFading ? "app-splash--fade" : ""}`}
    >
      <div className="app-splash__stage">
        <div className="app-splash__beams" />
        <div className="app-splash__icon-wrap">
          <span className="app-splash__halo" />
          <span className="app-splash__shine-sweep" />
          <img
            src="/icon-512.png"
            alt="Augur.edu"
            draggable={false}
            className="app-splash__icon"
          />
          <span className="app-splash__star-glow" />
        </div>
        <div className="app-splash__progress" role="presentation">
          <span />
        </div>
      </div>
    </div>
  );
}
