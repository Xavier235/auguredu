import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Gift, Sparkles, Snowflake, Star, TreePine, X } from "lucide-react";
import { getSeasonalTheme, seasonalContent, seasonalStorageKey } from "@/lib/seasonal";
import "./seasonal-cover.css";

function SnowLayer({ count = 18 }: { count?: number }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        // Negative delay: flakes are already mid-fall on first paint,
        // so a still screenshot shows snow instead of a blank card.
        delay: `${-((i % 9) * 0.7)}s`,
        duration: `${7 + (i % 6)}s`,
        size: 8 + (i % 4) * 3,
        opacity: 0.5 + ((i * 13) % 30) / 100,
      })),
    [count],
  );
  return (
    <div aria-hidden="true" className="seasonal-snow">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="seasonal-flake"
          style={{
            left: f.left,
            animationDelay: f.delay,
            animationDuration: f.duration,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Full-viewport snowfall shown for the whole seasonal window, even after
 * the greeting cover is dismissed. Flakes are spread across the screen
 * from the first paint (inline top/left + negative animation delay), so
 * they are visible in a still screenshot, not only while moving.
 * pointer-events stay off via CSS, so taps and inputs are unaffected.
 */
function SnowOverlay({ count = 48 }: { count?: number }) {
  // Snow piles up the longer you stay on/ in the app: a little bank grows
  // along the bottom edge over about a minute, then stops at a modest cap
  // so the bottom navigation stays readable. Reduced-motion visitors get
  // a small still bank instead of a growing one.
  const [secondsHere, setSecondsHere] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  useEffect(() => {
    if (reducedMotion) return;
    const t = window.setInterval(() => setSecondsHere((v) => v + 2), 2000);
    return () => window.clearInterval(t);
  }, [reducedMotion]);
  const pileHeight = reducedMotion ? 14 : Math.min(30, Math.round(secondsHere * 0.5));
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${(i * 37 + 13) % 100}%`,
        top: `${(i * 53 + 7) % 92}%`,
        delay: `${-((i % 7) * 0.9)}s`,
        duration: `${8 + (i % 6)}s`,
        size: 4 + (i % 4),
        opacity: 0.5 + ((i * 13) % 40) / 100,
      })),
    [count],
  );
  return (
    <div aria-hidden="true" data-testid="seasonal-snow-global" className="seasonal-snow seasonal-snow--global">
      {pileHeight > 0 ? (
        <div className="seasonal-pile" style={{ height: pileHeight }}>
          <svg viewBox="0 0 400 44" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 44 V26 Q35 10 75 20 T155 16 T235 24 T315 14 T400 22 V44 Z" fill="#f8fbff" />
          </svg>
        </div>
      ) : null}
      {flakes.map((f, i) => (
        <span
          key={i}
          className="seasonal-flake seasonal-flake--global"
          style={{
            left: f.left,
            top: f.top,
            animationDelay: f.delay,
            animationDuration: f.duration,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
          }}
        />
      ))}
    </div>
  );
}

export function SeasonalCover() {
  const theme = getSeasonalTheme();
  const [visible, setVisible] = useState(false);

  // Body-level festive frame persists for the whole seasonal day,
  // even after the cover itself is dismissed.
  useEffect(() => {
    if (!theme) return;
    document.body.dataset.seasonal = theme;
    document.body.classList.add("seasonal-active");
    return () => {
      delete document.body.dataset.seasonal;
      document.body.classList.remove("seasonal-active");
    };
  }, [theme]);

  useEffect(() => {
    if (!theme) return;
    try {
      const dismissed = localStorage.getItem(seasonalStorageKey(theme)) === "1";
      if (!dismissed) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, [theme]);

  const dismiss = useCallback(() => {
    setVisible(false);
    if (!theme) return;
    try {
      localStorage.setItem(seasonalStorageKey(theme), "1");
    } catch {
      /* private mode — next load will show again, which is fine */
    }
  }, [theme]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible, dismiss]);

  if (!theme) return null;

  const content = seasonalContent(theme);
  const isChristmas = theme === "christmas";

  return (
    <>
      <SnowOverlay />
      {visible ? (
    <div
      data-testid="seasonal-cover"
      data-theme={theme}
      role="dialog"
      aria-modal="true"
      aria-label={content.title}
      className={`seasonal-cover seasonal-cover--${theme}`}
    >
      <button
        type="button"
        aria-label="Dismiss festive cover"
        onClick={dismiss}
        className="seasonal-cover__backdrop"
      />
      <div className="seasonal-cover__card">
        <SnowLayer />
        <button
          type="button"
          aria-label="Close"
          onClick={dismiss}
          className="seasonal-cover__close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="seasonal-cover__icons" aria-hidden="true">
          {isChristmas ? (
            <>
              <span className="seasonal-cover__chip">
                <TreePine className="h-5 w-5" />
              </span>
              <span className="seasonal-cover__chip seasonal-cover__chip--accent">
                <Gift className="h-5 w-5" />
              </span>
              <span className="seasonal-cover__chip">
                <Snowflake className="h-5 w-5" />
              </span>
            </>
          ) : (
            <>
              <span className="seasonal-cover__chip">
                <Sparkles className="h-5 w-5" />
              </span>
              <span className="seasonal-cover__chip seasonal-cover__chip--accent">
                <Star className="h-5 w-5" />
              </span>
              <span className="seasonal-cover__chip">
                <Snowflake className="h-5 w-5" />
              </span>
            </>
          )}
        </div>

        <p className="seasonal-cover__eyebrow">{content.eyebrow}</p>
        <h2 className="seasonal-cover__title">{content.title}</h2>
        <p className="seasonal-cover__body">{content.body}</p>

        <button type="button" onClick={dismiss} className="seasonal-cover__cta">
          {content.cta}
          <ArrowRight className="h-4 w-4" />
        </button>
        <p className="seasonal-cover__foot">Augur · 2026</p>
      </div>
    </div>
      ) : null}
    </>
  );
}
