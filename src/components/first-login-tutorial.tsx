import { useEffect, useMemo, useState } from "react";
import { Sparkles, ArrowRight, ArrowLeft } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { featuresForTrack, newSinceVersion } from "@/lib/features";

const CURRENT = "v56";
const KEY = `auguredu_first_login_tutorial_${CURRENT}`;
const SEEN_KEY = "auguredu_last_seen_version";
const PROGRESS_KEY = `auguredu_tour_progress_${CURRENT}`;

export function FirstLoginTutorial() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  const [track, setTrack] = useState("");
  const [isUpdate, setIsUpdate] = useState(false);
  const ALL = useMemo(() => featuresForTrack(track), [track]);
  const NEWS = useMemo(() => {
    let stored = "v0";
    try { stored = localStorage.getItem(SEEN_KEY) ?? "v0"; } catch {}
    return newSinceVersion(stored, CURRENT);
  }, []);
  const STEPS = isUpdate && NEWS.length ? NEWS : ALL;

  useEffect(() => {
    let t: any;
    (async () => {
      if (!user) return;
      try {
        if (localStorage.getItem(KEY)) return;
        const seen = localStorage.getItem(SEEN_KEY);
        const hasNew = !!seen && seen !== CURRENT && newSinceVersion(seen, CURRENT).length > 0;
        setIsUpdate(hasNew);
        const { data }: any = await supabase.from("study_profiles").select("track").eq("user_id", user.id).maybeSingle();
        setTrack(String(data?.track ?? ""));
        let resume = 0;
        try { resume = parseInt(localStorage.getItem(PROGRESS_KEY) ?? "0", 10) || 0; } catch {}
        setStep(Math.max(0, resume));
        t = setTimeout(() => setShow(true), 600);
      } catch { t = setTimeout(() => setShow(true), 600); }
    })();
    return () => { if (t) clearTimeout(t); };
  }, [user?.id]);

  if (!show || !user || !STEPS.length) return null;
  const S = STEPS[Math.min(step, STEPS.length - 1)];
  const last = step >= STEPS.length - 1;
  const goTo = (to: string) => { navigate({ to: to as any }); };
  const persist = (n: number) => { try { localStorage.setItem(PROGRESS_KEY, String(n)); } catch {} };
  const next = () => { const n = step + 1; persist(n); setStep(n); goTo(STEPS[n].to); };
  const back = () => { const n = Math.max(step - 1, 0); persist(n); setStep(n); goTo(STEPS[n].to); };
  const finish = () => {
    try { localStorage.setItem(KEY, "1"); localStorage.setItem(SEEN_KEY, CURRENT); localStorage.removeItem(PROGRESS_KEY); } catch {}
    setShow(false);
    goTo("/");
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4" role="dialog" aria-label={isUpdate ? "New in Augur" : "Quick tour"}>
      <div data-lenis-prevent="" className="pointer-events-auto relative max-h-[82dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-border bg-card p-4 text-card-foreground shadow-xl sm:p-6">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-primary">
          <S.icon className="h-5 w-5" />
        </div>
        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {isUpdate ? `New in Augur · ${step + 1} of ${STEPS.length}` : `Quick tour · ${step + 1} of ${STEPS.length}`}
        </p>
        <h2 className="mt-1 text-[clamp(1.1rem,5vw,1.25rem)] font-semibold text-foreground break-words">{S.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground break-words">{S.body}</p>
        <div className="mt-4 flex gap-1.5">
          {STEPS.map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <button onClick={step > 0 ? back : undefined} disabled={step <= 0} className="inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-medium text-muted-foreground disabled:opacity-40 hover:text-foreground">
            {step > 0 && <ArrowLeft className="h-3.5 w-3.5" />} Back
          </button>
          {!last ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button onClick={() => { persist(step); goTo(S.to); }} className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted">Take me there</button>
              <button onClick={next} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90">Next <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
          ) : (
            <button onClick={finish} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"><Sparkles className="h-3.5 w-3.5" /> Finish</button>
          )}
        </div>
      </div>
    </div>
  );
}
