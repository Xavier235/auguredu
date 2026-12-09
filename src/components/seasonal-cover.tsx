import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Gift, Sparkles, Snowflake, Star, TreePine, X } from "lucide-react";
import { getSeasonalTheme, seasonalContent, seasonalStorageKey } from "@/lib/seasonal";
import "./seasonal-cover.css";

function SnowLayer({ count = 18 }: { count?: number }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        delay: `${(i % 9) * 0.7}s`,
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

  if (!theme || !visible) return null;

  const content = seasonalContent(theme);
  const isChristmas = theme === "christmas";

  return (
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
  );
}
