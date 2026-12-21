import { useMemo, type CSSProperties } from "react";
import { X } from "lucide-react";

/**
 * Feedback-only micro-interactions (from the TikTok roundup Debola sent).
 * Restrained by design: these fire on clear feedback moments (pass, points
 * landing, wrong answer, loading, clearing a search) - never as decoration
 * on the home screen. Plain content still reads fine with reduced motion.
 */

/** Animated success check: circle draws in, then the tick. */
export function SuccessCheck({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 52 52" className={className} fill="none" aria-hidden="true">
      <circle cx="26" cy="26" r="24" stroke="currentColor" strokeWidth="3" className="augur-check-circle" />
      <path d="M14 27l8 8 16-17" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="augur-check-path" />
    </svg>
  );
}

/** Per-answer mark for submitted review rows (21 Dec item F): a small
 * animated tick ONLY when the real marking logic says the answer is
 * correct. Wrong/unanswered keep the plain X (and the existing row shake
 * in the routes). The tick reuses SuccessCheck's draw animation wrapped
 * in a short springy pop; it stills completely under reduced motion
 * (see styles.css) and always carries a text label for screen readers. */
export function AnswerMark({
  correct,
  className = "h-5 w-5",
  correctClassName = "text-emerald-300",
  wrongClassName = "text-rose-300",
}: {
  correct: boolean;
  className?: string;
  correctClassName?: string;
  wrongClassName?: string;
}) {
  if (correct) {
    return (
      <span className={`augur-correct-pop inline-flex shrink-0 ${className} ${correctClassName}`} role="img" aria-label="Correct answer">
        <SuccessCheck className="h-full w-full" />
      </span>
    );
  }
  return (
    <span className={`inline-flex shrink-0 ${className} ${wrongClassName}`} role="img" aria-label="Wrong answer">
      <X className="h-full w-full" />
    </span>
  );
}

const CONFETTI_COLORS = ["#8b5cf6", "#f59e0b", "#10b981", "#38bdf8", "#f472b6"];

function pseudoRandom(seed: number) {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

/** One-shot confetti burst. Render inside a relative parent; pieces fall once. */
export function ConfettiBurst({ show = false, pieces = 26 }: { show?: boolean; pieces?: number }) {
  const items = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        left: 6 + pseudoRandom(i * 3 + 1) * 88,
        delay: pseudoRandom(i * 3 + 2) * 0.18,
        duration: 0.9 + pseudoRandom(i * 3 + 3) * 0.7,
        drift: Math.round((pseudoRandom(i * 3 + 4) - 0.5) * 90),
        spin: Math.round(240 + pseudoRandom(i * 3 + 5) * 540),
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        width: Math.round(6 + pseudoRandom(i * 3 + 6) * 5),
        round: i % 3 === 0,
      })),
    [pieces],
  );
  if (!show) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {items.map((p, i) => (
        <span
          key={i}
          className="augur-confetti-piece"
          style={
            {
              left: `${p.left}%`,
              width: p.width,
              height: p.width * 1.5,
              background: p.color,
              borderRadius: p.round ? "50%" : "2px",
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
              "--augur-drift": `${p.drift}px`,
              "--augur-spin": `${p.spin}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Number that pops (slight 3D tilt) whenever its value changes.
 * Used for the points balance so a credit/spend is felt, not just seen.
 */
export function AnimatedNumber({
  value,
  format = (n: number) => n.toLocaleString(),
  className = "",
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  return (
    <span key={value} className={`augur-number-pop inline-block ${className}`}>
      {format(value)}
    </span>
  );
}

/** Clear (x) button for search fields; dissolves in when the field has text. */
export function SearchClearButton({
  onClear,
  label = "Clear search",
  className = "",
}: {
  onClear: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClear}
      className={`augur-dissolve-in hit-44 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted ${className}`}
    >
      <X className="h-3.5 w-3.5" />
    </button>
  );
}

/** Skeleton question cards shown while real questions are loading. */
export function QuestionSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div aria-hidden="true" className="mt-6 space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-3xl border border-border bg-card p-6">
          <div className="h-3 w-28 animate-pulse rounded bg-muted" />
          <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-muted" />
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className="h-11 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
