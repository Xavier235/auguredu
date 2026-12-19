import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/**
 * Non-blocking offline pill. Sits top-centre below the header, clear
 * of the bottom-right Augur FAB (standing UX rule: toasts/banners
 * never collide with the FAB). Pointer-events off so it never blocks
 * tapping through.
 */
export function OfflineNotice() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-[72px] z-[70] flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card/95 px-4 py-2 text-xs font-medium text-foreground shadow-lg backdrop-blur"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-primary" />
      <span>Offline — study features still work</span>
    </div>
  );
}
