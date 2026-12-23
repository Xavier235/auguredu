import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { loadClarityAnalytics } from "@/lib/clarity";

const STORAGE_KEY = "auguredu_cookie_notice_acknowledged";

export function CookieBanner() {
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY)) {
        setAcknowledged(true);
        loadClarityAnalytics();
      }
    } catch {}
    // Settings offers "show again" so people can re-read the notice.
    const showAgain = () => setAcknowledged(false);
    window.addEventListener("auguredu:show-cookie-notice", showAgain);
    return () => window.removeEventListener("auguredu:show-cookie-notice", showAgain);
  }, []);

  const acknowledge = () => {
    setAcknowledged(true);
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {}
    loadClarityAnalytics();
  };

  if (acknowledged) return null;

  return (
    <div
      className="fixed bottom-5 left-4 right-4 sm:left-5 sm:right-auto z-50 glass-strong rounded-2xl px-4 py-3 max-w-[min(92vw,520px)]"
      style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
      role="dialog"
      aria-label="Cookie notice"
    >
      <div className="flex items-start gap-3">
        <p className="flex-1 text-xs leading-relaxed text-muted-foreground">
          We use strictly necessary storage — the sidebar_state cookie and Supabase Auth storage to keep you signed in, and Microsoft Clarity analytics to understand how AugurEdu is used. We do not use advertising cookies. Read our{" "}
          <Link to="/cookie-policy" className="underline hover:text-cyan-200">
            Cookie policy
          </Link>
          .
        </p>
        <button
          onClick={acknowledge}
          aria-label="Dismiss cookie notice"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <button
        onClick={acknowledge}
        aria-label="Acknowledge cookie notice"
        className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
      >
        Acknowledge
      </button>
    </div>
  );
}
