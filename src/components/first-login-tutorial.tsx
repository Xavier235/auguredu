import { useEffect, useState } from "react";
import {
  Sparkles,
  TrendingUp,
  BookOpen,
  ClipboardList,
  MessagesSquare,
  ClipboardList as HomeworkIcon,
  UserRound,
  X,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useNavigate } from "@tanstack/react-router";

const KEY = "auguredu_first_login_tutorial_v1";

const STEPS = [
  {
    icon: UserRound,
    title: "1. Set up your profile first",
    body: "Add a photo, pick your @username, and set your university & department — classmates find you by @username.",
    to: "/profile",
  },
  {
    icon: Sparkles,
    title: "2. Welcome to your dashboard",
    body: "This is your home after you sign in. Your greeting is at the top, homework is first, then tools, then your readiness.",
    to: "/",
  },
  {
    icon: TrendingUp,
    title: "3. Predictor next",
    body: "Run the JAMB predictor in about 60 seconds. You get an honest admission chance, not a guess.",
    to: "/predictor",
  },
  {
    icon: BookOpen,
    title: "4. Course notes",
    body: "91 NUC certified courses in one place. Search CSC 101 or any course code, free notes with source links.",
    to: "/courses",
  },
  {
    icon: ClipboardList,
    title: "5. Exams & Quiz",
    body: "Exams is for university & Post-UTME (uni-paced). Quiz is for JAMB / WAEC / NECO. Pick your lane.",
    to: "/exam",
  },
  {
    icon: MessagesSquare,
    title: "6. Campus",
    body: "Find classmates by @username, start group chats and check profiles before you message.",
    to: "/campus",
  },
  {
    icon: HomeworkIcon,
    title: "7. Homework board",
    body: "Assignments, deadlines and past questions in one amber band. Never miss a submission.",
    to: "/study-plan",
  },
];

export function FirstLoginTutorial() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    let t: any;
    try {
      if (!user) return;
      if (!localStorage.getItem(KEY)) t = setTimeout(() => setShow(true), 600);
    } catch {}
    return () => { if (t) clearTimeout(t); };
  }, [user?.id]);

  useEffect(() => {
    const replay = () => {
      try {
        localStorage.removeItem(KEY);
      } catch {}
      setStep(0);
      setShow(true);
    };
    window.addEventListener("auguredu:replay-tutorial", replay);
    return () => window.removeEventListener("auguredu:replay-tutorial", replay);
  }, []);

  if (!show || !user) return null;
  const goTo = (to: string) => { navigate({ to: to as any }); };
  const done = (to?: string) => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
    setShow(false);
    if (to) goTo(to);
  };
  const next = () => { const n = Math.min(step + 1, STEPS.length - 1); setStep(n); goTo(STEPS[n].to); };
  const back = () => { const n = Math.max(step - 1, 0); setStep(n); goTo(STEPS[n].to); };
  const S = STEPS[step];
  const last = step === STEPS.length - 1;

  // Non-blocking bottom sheet, theme tokens only (no glass/cyan).
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4"
      role="dialog"
      aria-label="Quick tour"
    >
      <div className="pointer-events-auto relative max-h-[82dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-border bg-card p-4 text-card-foreground shadow-xl sm:p-6">
        <button
          onClick={() => done()}
          aria-label="Skip tour"
          className="absolute right-3 top-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-muted sm:right-4 sm:top-4"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-primary">
          <S.icon className="h-5 w-5" />
        </div>
        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground" style={{ fontSize: "0.75rem" }}>
          Quick tour · {step + 1} of {STEPS.length}
        </p>
        <h2 className="mt-1 text-[clamp(1.1rem,5vw,1.25rem)] font-semibold text-foreground break-words pr-10">{S.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground break-words">{S.body}</p>
        <div className="mt-4 flex gap-1.5">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`}
            />
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            onClick={() => (step > 0 ? back() : done())}
            className="inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            {step > 0 && <ArrowLeft className="h-3.5 w-3.5" />}
            {step > 0 ? "Back" : "Skip"}
          </button>
          {!last ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button onClick={() => goTo(S.to)} className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted">Take me there</button>
              <button onClick={next} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90">Next <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button onClick={() => goTo(S.to)} className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted">Take me there</button>
              <button onClick={() => done("/")} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"><Sparkles className="h-3.5 w-3.5" /> Got it</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
