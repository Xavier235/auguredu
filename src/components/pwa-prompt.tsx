import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

/**
 * PWA install prompt that works everywhere:
 * - Android Chrome / Edge / Samsung: uses beforeinstallprompt.
 * - iPhone / iPad Safari: shows Share → Add to Home Screen steps
 *   (iOS has no beforeinstallprompt).
 * - Desktop Chrome: also uses beforeinstallprompt when available.
 * Hides when already installed (standalone) or dismissed recently.
 */
export function PwaPrompt() {
  const [deferred, setDeferred] = useState<any>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    const ios =
      /iphone|ipad|ipod/i.test(ua) ||
      (navigator.platform === "MacIntel" && (navigator as any).maxTouchPoints > 1);
    setIsIOS(ios);

    try {
      const raw = localStorage.getItem("auguredu_pwa_dismissed");
      if (raw) {
        const ts = parseInt(raw, 10);
        if (!Number.isNaN(ts) && Date.now() - ts < 7 * 24 * 60 * 60 * 1000) setDismissed(true);
      }
    } catch {}

    const onBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferred(e);
    };
    const onAppInstalled = () => {
      setIsStandalone(true);
      setDeferred(null);
      try { localStorage.setItem("auguredu_pwa_installed", "1"); } catch {}
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem("auguredu_pwa_dismissed", String(Date.now())); } catch {}
  };

  if (isStandalone || dismissed) return null;

  // Android / desktop Chrome path
  if (deferred) {
    return (
      <div
        className="fixed left-4 right-4 sm:left-auto sm:right-5 bottom-5 z-50 glass-strong rounded-2xl px-4 py-3 flex items-center gap-3 text-sm max-w-[min(92vw,420px)] mx-auto sm:mx-0"
        style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
        role="dialog"
        aria-label="Install Augur.edu"
      >
        <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-xl shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="font-semibold leading-tight">Install Augur.edu</p>
          <p className="text-xs text-muted-foreground leading-tight">Study features offline after first load • Opens like an app</p>
        </div>
        <button
          onClick={async () => {
            await deferred.prompt();
            const choice = await deferred.userChoice;
            if (choice?.outcome === "accepted") setIsStandalone(true);
            setDeferred(null);
          }}
          className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground min-h-[44px] min-w-[44px] justify-center shrink-0"
        >
          <Download className="h-4 w-4" /> Install
        </button>
        <button
          onClick={dismiss}
          aria-label="Dismiss install prompt"
          className="inline-flex items-center justify-center h-11 w-11 rounded-full text-muted-foreground shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  // iOS / iPad Safari path — no beforeinstallprompt, guide the user.
  if (isIOS) {
    return (
      <div
        className="fixed left-4 right-4 sm:left-auto sm:right-5 bottom-5 z-50 glass-strong rounded-2xl px-4 py-3 max-w-[min(92vw,420px)] mx-auto sm:mx-0"
        style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
        role="dialog"
        aria-label="Add Augur.edu to Home Screen"
      >
        {!showIOSGuide ? (
          <div className="flex items-center gap-3 text-sm">
            <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-xl shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold leading-tight">Add Augur to Home Screen</p>
              <p className="text-xs text-muted-foreground leading-tight">Opens full-screen like an app</p>
            </div>
            <button
              onClick={() => setShowIOSGuide(true)}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground min-h-[44px] min-w-[44px] justify-center shrink-0"
            >
              <Share className="h-4 w-4" /> How
            </button>
            <button
              onClick={dismiss}
              aria-label="Dismiss"
              className="inline-flex items-center justify-center h-11 w-11 rounded-full text-muted-foreground shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="text-sm space-y-3">
            <div className="flex items-center gap-3">
              <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-xl shrink-0" />
              <p className="font-semibold leading-tight flex-1">Install in 3 taps</p>
              <button onClick={dismiss} aria-label="Dismiss" className="inline-flex items-center justify-center h-11 w-11 rounded-full text-muted-foreground shrink-0">
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="list-decimal ml-5 space-y-2 text-xs text-muted-foreground leading-relaxed">
              <li>Tap the <span className="text-foreground font-medium">Share</span> button at the bottom of Safari (the square with an arrow).</li>
              <li>Scroll down and tap <span className="text-foreground font-medium">Add to Home Screen</span>.</li>
              <li>Tap <span className="text-foreground font-medium">Add</span> — Augur will open full-screen with no browser bar.</li>
            </ol>
            <p className="text-[11px] text-muted-foreground">Tip: on iPad, Share is at the top-right of Safari.</p>
          </div>
        )}
      </div>
    );
  }

  return null;
}
