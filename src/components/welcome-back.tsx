import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { tierLabel } from "@/lib/payments-config";
import { loadHistory } from "@/lib/history";
import { TrendingUp, GraduationCap, Crown, ArrowRight, History, Sparkles, CalendarDays, Clock3 } from "lucide-react";

type LastPred = { label: string | null; top_course: string | null; top_course_chance: number | null; aggregate_score: number | null; created_at: string } | null;

export function WelcomeBack() {
  const { user, session } = useAuth();
  const [tier, setTier] = useState("free");
  const [displayName, setDisplayName] = useState("");
  const [lastPred, setLastPred] = useState<LastPred>(null);
  const [predCount, setPredCount] = useState(0);
  const [now, setNow] = useState(new Date());

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);

  useEffect(() => {
    if (!user) return;
    const metaName = (user.user_metadata as any)?.full_name || (user.user_metadata as any)?.name || "";
    const emailName = (user.email || "").split("@")[0]?.replace(/[._-]+/g, " ").trim();
    setDisplayName(String(metaName || emailName || "Student").split(/\s+/)[0]);
    (async () => {
      try {
        const { data: prof } = await supabase.from("profiles").select("display_name, subscription_tier").eq("id", user.id).maybeSingle();
        if ((prof as any)?.display_name) setDisplayName(String((prof as any).display_name).split(/\s+/)[0]);
        setTier((prof as any)?.subscription_tier ?? "free");
        const { data: preds } = await supabase.from("predictions").select("label, top_course, top_course_chance, aggregate_score, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10);
        const rows = (preds as any[]) ?? [];
        setPredCount(rows.length);
        if (rows[0]) setLastPred(rows[0]);
      } catch { /* fall back to local history */ }
      const local = loadHistory();
      if (!local.length && local[0]) { /* noop */ }
      if (!lastPred && local[0]) {
        setLastPred({ label: local[0].label, top_course: local[0].result.topCourses[0]?.course ?? null, top_course_chance: local[0].result.topCourses[0]?.admissionChance ?? null, aggregate_score: local[0].result.aggregateScore, created_at: new Date(local[0].createdAt).toISOString() });
        setPredCount(p => Math.max(p, local.length));
      }
    })();
  }, [user?.id]);

  const greeting = useMemo(() => {
    const h = now.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }, [now]);

  if (!user) return null;
  const lastLogin = (session as any)?.user?.last_sign_in_at ? new Date((session as any).user.last_sign_in_at) : new Date((user as any).last_sign_in_at ?? now);
  const dateStr = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const timeStr = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const isPremium = tier !== "free";

  return (
    <section aria-label="Welcome back" className="mx-auto max-w-7xl px-6 pt-8">
      <div className="glass-strong relative overflow-hidden rounded-[28px] p-6 md:p-8">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-100"><Sparkles className="h-3 w-3" /> Welcome back</div>
              <h2 className="mt-3 font-display text-3xl font-bold md:text-4xl">{greeting}, <span className="text-gradient">{displayName}</span></h2>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" /> {dateStr}</span>
                <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> {timeStr} · Lagos</span>
                <span className="hidden sm:inline">{user.email}</span>
              </p>
            </div>
            <div className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold ${isPremium ? "border-amber-400/40 bg-amber-400/10 text-amber-200" : "border-white/10 bg-white/[0.04] text-white/80"}`}>
              <Crown className="h-4 w-4" /> {isPremium ? tierLabel(tier) : "Free plan"}
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur">
              <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Last prediction</div>
              {lastPred ? (<><div className="mt-2 font-display text-lg font-semibold leading-tight">{lastPred.top_course || lastPred.label || "Prediction"}</div><div className="mt-1 text-sm text-muted-foreground">{typeof lastPred.top_course_chance === "number" ? `${lastPred.top_course_chance}% chance` : ""}{typeof lastPred.aggregate_score === "number" ? ` · aggregate ${Number(lastPred.aggregate_score).toFixed(1)}/100` : ""}</div><div className="mt-1 text-xs text-muted-foreground">{new Date(lastPred.created_at).toLocaleDateString()}</div></>) : (<><div className="mt-2 font-display text-lg font-semibold">None saved yet</div><div className="mt-1 text-sm text-muted-foreground">Run one — takes 60 seconds</div></>)}
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur">
              <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Admission chances</div>
              <div className="mt-2 font-display text-3xl font-bold text-gradient">{typeof lastPred?.top_course_chance === "number" ? `${lastPred.top_course_chance}%` : predCount > 0 ? "On track" : "—"}</div>
              <div className="mt-1 text-sm text-muted-foreground">{lastPred?.top_course || `${predCount} saved prediction${predCount === 1 ? "" : "s"}`}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur">
              <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Account status</div>
              <div className="mt-2 font-display text-lg font-semibold">{isPremium ? "Premium active" : "Free tier"}</div>
              <div className="mt-1 text-sm text-muted-foreground">{isPremium ? "Unlimited predictions & lecturer chat" : "Upgrade for lecturer chat + drills"}</div>
              <div className="mt-1 text-xs text-muted-foreground">Last sign-in: {isNaN(lastLogin as any) ? "recently" : lastLogin.toLocaleString()}</div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/predictor" className="btn-futur btn-shine inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white"><TrendingUp className="h-4 w-4" /> Run new prediction <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/profile" className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-medium backdrop-blur hover:border-cyan-300/30"><History className="h-4 w-4" /> View history</Link>
            <Link to="/pricing" className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-medium backdrop-blur hover:border-cyan-300/30"><GraduationCap className="h-4 w-4" /> Go to pricing</Link>
            <Link to="/quiz" className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-medium backdrop-blur hover:border-cyan-300/30"><Sparkles className="h-4 w-4" /> Free quiz</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
