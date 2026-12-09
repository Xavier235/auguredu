import { useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { Megaphone, X } from "lucide-react";

export function AnnouncementBar() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(true);
  // Replaced by FeatureBanner on the preview (ported globally later).
  if (pathname === "/home-preview") return null;
  if (!open) return null;
  return (
    <div className="relative z-40 flex items-center justify-center gap-3 border-b border-cyan-300/20 bg-gradient-to-r from-cyan-400/15 via-violet-500/15 to-fuchsia-500/10 px-4 py-2 text-center text-xs text-cyan-50">
      <Megaphone className="h-3.5 w-3.5 shrink-0 text-cyan-200" />
      <p>New: free <span className="underline">Quiz</span> and <span className="underline">Course notes</span> pages — try them now.</p>
      <button onClick={() => setOpen(false)} aria-label="Dismiss announcement" className="shrink-0 rounded-full p-1 hover:bg-white/10"><X className="h-3.5 w-3.5" /></button>
    </div>
  );
}
