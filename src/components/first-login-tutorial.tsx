import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Sparkles, ArrowRight, ArrowLeft, Check, PartyPopper } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { featuresForTrack, newSinceVersion } from "@/lib/features";
import { tourEncouragement, tourStopsLeft, TOUR_BURST } from "@/lib/tour-fun";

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
  const [dir, setDir] = useState<"next" | "back">("next");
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
  const next = () => { const n = step + 1; setDir("next"); persist(n); setStep(n); goTo(STEPS[n].to); };
  const back = () => { const n = Math.max(step - 1, 0); setDir("back"); persist(n); setStep(n); goTo(STEPS[n].to); };
  const cheer = tourEncouragement(step, STEPS.length);
  const stopsLeft = tourStopsLeft(step, STEPS.length);
  const finish = () => {
    try { localStorage.setItem(KEY, "1"); localStorage.setItem(SEEN_KEY, CURRENT); localStorage.removeItem(PROGRESS_KEY); } catch {}
    setShow(false);
    goTo("/");
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4" role="dialog" aria-label={isUpdate ? "New in Augur" : "Quick tour"}>
      <div data-lenis-prevent="" className="augur-tour-sheet pointer-events-auto relative max-h-[82dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-border bg-card p-4 pt-5 text-card-foreground shadow-xl sm:p-6 sm:pt-7">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 rounded-t-3xl" style={{ background: "var(--pop-grad)" }} />
        <div key={`${S.id}-${dir}`} className={dir === "back" ? "augur-tour-in-back" : "augur-tour-in-next"}>
          <div className="relative inline-block">
            <div key={S.id} className="augur-tour-icon inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-primary shadow-sm">
              <S.icon className="h-6 w-6" />
            </div>
            {last && (
              <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2">
                {TOUR_BURST.map((p, i) => (
                  <span key={i} className="augur-tour-burst-piece" style={{ "--tour-dx": `${p.dx}px`, "--tour-dy": `${p.dy}px`, animationDelay: `${p.delay}ms`, background: p.color } as CSSProperties} />
                ))}
              </div>
            )}
          </div>
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {isUpdate ? `New in Augur · ${step + 1} of ${STEPS.length}` : `Quick tour · ${step + 1} of ${STEPS.length}`}
          </p>
          <h2 className="mt-1 text-[clamp(1.1rem,5vw,1.25rem)] font-semibold text-foreground break-words">{S.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground break-words">{S.body}</p>
          <p aria-live="polite" className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            {last ? <PartyPopper className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            {cheer}
          </p>
        </div>
        <div className="mt-4 flex gap-1.5" role="progressbar" aria-label={isUpdate ? "New in Augur progress" : "Quick tour progress"} aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={Math.min(step + 1, STEPS.length)}>
          {STEPS.map((_, i) => (
            <span key={i} aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <span className="augur-bar-smooth block h-full rounded-full bg-primary" style={{ width: i <= step ? "100%" : "0%" }} />
            </span>
          ))}
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {last ? <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          {stopsLeft}
        </p>
        <div className="mt-5 flex items-center justify-between gap-3">
          <button onClick={step > 0 ? back : undefined} disabled={step <= 0} className="inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-medium text-muted-foreground disabled:opacity-40 hover:text-foreground">
            {step > 0 && <ArrowLeft className="h-3.5 w-3.5" />} Back
          </button>
          {!last ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button onClick={() => { persist(step); goTo(S.to); }} className="btn-press inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted">Take me there</button>
              <button onClick={next} className="btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90">Next <ArrowRight className="h-4 w-4" /></button>
            </div>
          ) : (
            <button onClick={finish} className="btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"><PartyPopper className="h-4 w-4" /> Finish — let’s go</button>
          )}
        </div>
      </div>
    </div>
  );
}
