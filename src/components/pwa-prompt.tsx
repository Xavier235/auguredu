import { useEffect, useState } from "react";
import { Download } from "lucide-react";

export function PwaPrompt() {
  const [deferred, setDeferred] = useState<any>(null);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    const h = (e: any) => { e.preventDefault(); setDeferred(e); };
    window.addEventListener("beforeinstallprompt", h);
    try { if (localStorage.getItem("auguredu_pwa_dismissed")) setDismissed(true); } catch {}
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  if (!deferred || dismissed) return null;
  return (
    <div className="fixed bottom-5 left-4 z-50 glass-strong rounded-full px-4 py-2.5 flex items-center gap-3 text-sm">
      <span>Install Augur.edu?</span>
      <button onClick={async () => { await deferred.prompt(); setDeferred(null); }} className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"><Download className="h-3 w-3" /> Install</button>
      <button onClick={() => { setDismissed(true); try { localStorage.setItem("auguredu_pwa_dismissed", "1"); } catch {} }} className="text-xs text-muted-foreground">Later</button>
    </div>
  );
}
