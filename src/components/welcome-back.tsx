import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { tierLabel } from "@/lib/payments-config";
import { TrendingUp, GraduationCap, Crown, History, CalendarDays, Clock3 } from "lucide-react";

export function WelcomeBack() {
  const { user } = useAuth();
  const [tier, setTier] = useState("free");
  const [displayName, setDisplayName] = useState("");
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
      } catch { /* keep defaults */ }
    })();
  }, [user?.id]);

  const greeting = useMemo(() => {
    const h = now.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }, [now]);

  if (!user) return null;
  const dateStr = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const timeStr = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const isPremium = tier !== "free";

  return (
    <section aria-label="Welcome back" className="mx-auto max-w-7xl px-6 pt-6">
      <div className="rounded-2xl border border-border bg-card px-4 py-3">
        <p className="font-display text-lg font-bold leading-tight text-foreground whitespace-normal break-words">{greeting}, <span className="text-primary">{displayName}</span></p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {dateStr}</span>
            <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" /> {timeStr} · Lagos</span>
          </p>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${isPremium ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300" : "border-border bg-muted text-muted-foreground"}`}>
            <Crown className="h-3.5 w-3.5" /> {isPremium ? tierLabel(tier) : "Free"}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <Link to="/predictor" title="Run prediction" aria-label="Run prediction" className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-primary hover:bg-accent"><TrendingUp className="h-4 w-4" /></Link>
            <Link to="/profile" title="View history" aria-label="View history" className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-foreground hover:bg-accent"><History className="h-4 w-4" /></Link>
            <Link to="/pricing" title="Pricing" aria-label="Pricing" className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-foreground hover:bg-accent"><GraduationCap className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
