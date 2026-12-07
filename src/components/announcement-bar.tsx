import { useState } from "react";
import { Megaphone, X } from "lucide-react";

export function AnnouncementBar() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className="relative z-40 flex items-center justify-center gap-3 border-b border-cyan-300/20 bg-gradient-to-r from-cyan-400/15 via-violet-500/15 to-fuchsia-500/10 px-4 py-2 text-center text-xs text-cyan-50">
      <Megaphone className="h-3.5 w-3.5 shrink-0 text-cyan-200" />
      <p><span className="font-semibold">Paystack test mode:</span> add your keys in settings to accept live payments. Meanwhile you can still bank-transfer via Opay. Try the new free <span className="underline">Quiz</span> and <span className="underline">Course notes</span> pages.</p>
      <button onClick={() => setOpen(false)} aria-label="Dismiss announcement" className="shrink-0 rounded-full p-1 hover:bg-white/10"><X className="h-3.5 w-3.5" /></button>
    </div>
  );
}
