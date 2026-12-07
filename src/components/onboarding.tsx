import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Sparkles, UserRound, Gauge, Crown, X, ArrowRight, ArrowLeft } from "lucide-react";

const KEY = "auguredu_onboarded_v1";

const STEPS = [
  { icon: UserRound, title: "Tell Augur about you", body: "Add your school and level in My profile so predictions and study plans match your reality — not a generic guess." },
  { icon: Gauge, title: "Try the predictor", body: "Enter your JAMB, Post-UTME and O'Level in 60 seconds. See your aggregate score, best-fit course and honest admission chances." },
  { icon: Crown, title: "Upgrade when ready", body: "Free covers the essentials. Go Premium for lecturer-level chat, WAEC/NECO/JAMB drills and unlimited predictions." },
];

export function Onboarding() {
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  useEffect(() => {
    try { if (!localStorage.getItem(KEY)) setShow(true); } catch {}
  }, []);
  if (!show) return null;
  const done = () => { try { localStorage.setItem(KEY, "1"); } catch {} setShow(false); };
  const S = STEPS[step];
  // Non-blocking welcome: anchored bottom sheet, no full-screen backdrop,
  // so the page underneath stays scrollable (fixes "scrolling not working").
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex items-end justify-center p-4" role="dialog" aria-label="Welcome to Augur.edu">
      <div className="glass-strong pointer-events-auto w-full max-w-md rounded-[28px] p-7 relative shadow-2xl">
        <button onClick={done} aria-label="Skip welcome" className="absolute right-4 top-4 rounded-full p-1 hover:bg-white/10"><X className="h-4 w-4" /></button>
        <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-400/15 to-violet-500/15"><S.icon className="h-5 w-5 text-cyan-200" /></div>
        <div className="text-[11px] uppercase tracking-[0.2em] text-cyan-200/70">Welcome · {step + 1} of {STEPS.length}</div>
        <h2 className="mt-2 font-display text-2xl font-semibold">{S.title}</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{S.body}</p>
        <div className="mt-5 flex gap-1.5">{STEPS.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-gradient-to-r from-cyan-400 to-violet-500" : "bg-white/10"}`} />)}</div>
        <div className="mt-6 flex items-center justify-between gap-3">
          <button onClick={() => step > 0 ? setStep(step - 1) : done()} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-white">{step > 0 && <ArrowLeft className="h-3.5 w-3.5" />}{step > 0 ? "Back" : "Skip"}</button>
          {step < STEPS.length - 1 ? (
            <button onClick={() => setStep(step + 1)} className="btn-futur inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white">Next <ArrowRight className="h-3.5 w-3.5" /></button>
          ) : (
            <div className="flex gap-2">
              <Link to="/predictor" onClick={done} className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 px-4 py-2.5 text-sm text-cyan-100">Try predictor</Link>
              <button onClick={done} className="btn-futur inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white"><Sparkles className="h-3.5 w-3.5" /> Start</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
