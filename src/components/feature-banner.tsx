import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Megaphone, X, ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";

type Announcement = {
  id: string;
  text: string;
  cta: string;
  to: string;
};

const ANNOUNCEMENTS: Announcement[] = [
  { id: "nuc-courses", text: "New: NUC course notes — 91 courses", cta: "Browse notes", to: "/courses" },
  { id: "campus-fullscreen", text: "New: Campus full-screen chats", cta: "Open Campus", to: "/campus" },
  { id: "study-buddy-faster", text: "New: Study Buddy is faster", cta: "Try chat", to: "/chat" },
  { id: "professor-premium", text: "Professor Augur is premium-only", cta: "See plans", to: "/pricing" },
  { id: "quiz-exams-split", text: "New: Quiz is JAMB/WAEC/NECO, Exams is uni", cta: "Start quiz", to: "/quiz" },
  { id: "profile-search", text: "Profile pictures + @username search live in Campus", cta: "Find people", to: "/campus" },
];

const SEEN_PREFIX = "augur_banner_seen_";
const ROTATE_MS = 8000;

export function FeatureBanner() {
  const [visible, setVisible] = useState<Announcement[]>(ANNOUNCEMENTS);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    try {
      const unseen = ANNOUNCEMENTS.filter((a) => !localStorage.getItem(SEEN_PREFIX + a.id));
      setVisible(unseen);
    } catch {
      setVisible(ANNOUNCEMENTS);
    }
  }, []);

  useEffect(() => {
    if (visible.length <= 1 || paused) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % visible.length), ROTATE_MS);
    return () => clearInterval(t);
  }, [visible.length, paused]);

  if (visible.length === 0) return null;
  const current = visible[idx % visible.length];

  const dismiss = () => {
    try {
      localStorage.setItem(SEEN_PREFIX + current.id, "1");
    } catch {}
    const next = visible.filter((a) => a.id !== current.id);
    setVisible(next);
    setIdx(0);
  };

  const step = (d: number) => setIdx((i) => (i + d + visible.length) % visible.length);

  return (
    <div
      className="border-b border-border bg-card text-card-foreground"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="mx-auto flex w-full max-w-7xl min-w-0 items-center justify-center gap-1 px-2 py-1.5 sm:gap-3 sm:px-6">
        <Megaphone className="h-3.5 w-3.5 shrink-0 text-primary" />
        <p className="min-w-0 flex-1 text-center text-xs leading-snug text-muted-foreground break-words sm:text-sm">
          <span className="font-medium text-foreground">{current.text}</span>
          {" · "}
          <Link to={current.to} className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-primary hover:underline sm:min-h-0">
            {current.cta} <ArrowRight className="h-3 w-3" />
          </Link>
        </p>
        {visible.length > 1 ? (
          <span className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => step(-1)}
              aria-label="Previous announcement"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="hidden items-center gap-1 min-[560px]:flex" aria-label={`Announcement ${idx + 1} of ${visible.length}`}>
              {visible.map((a, i) => (
                <button
                  key={a.id}
                  onClick={() => setIdx(i)}
                  aria-label={`Go to announcement ${i + 1}`}
                  aria-current={i === idx % visible.length}
                  className={`flex min-h-[44px] min-w-[44px] items-center justify-center sm:min-h-0 sm:min-w-0`}>
                    <span className={`h-1.5 rounded-full ${i === idx % visible.length ? "w-4 bg-primary" : "w-1.5 bg-muted-foreground/30"}`} />
                </button>
              ))}
            </span>
            <button
              onClick={() => step(1)}
              aria-label="Next announcement"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </span>
        ) : null}
        <button
          onClick={dismiss}
          aria-label="Dismiss announcement"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
