import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { loadHistory } from "@/lib/history";
import { TrendingUp, GraduationCap } from "lucide-react";

export const Route = createFileRoute("/insights")({
  head: () => ({
    meta: pageMeta({
      title: "My Insights — Prediction Analytics | Augur.edu",
      description: "Your prediction counts, average aggregate and chance trends at a glance.",
      path: "/insights",
    }),
    links: canonical("/insights"),
  }),
  component: InsightsPage,
});

function InsightsPage() {
  const { user } = useAuth();
  const [count, setCount] = useState(0);
  const [avgAgg, setAvgAgg] = useState<number | null>(null);
  const [avgChance, setAvgChance] = useState<number | null>(null);
  const [bars, setBars] = useState<{ label: string; value: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      let rows: any[] = [];
      if (user) {
        try {
          const { data } = await supabase.from("predictions").select("aggregate_score, top_course_chance, label, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
          rows = (data as any[]) ?? [];
        } catch {}
      }
      const local = loadHistory();
      const merged = rows.length ? rows.map(r => ({ agg: Number(r.aggregate_score), chance: Number(r.top_course_chance ?? 0), label: r.label || "Prediction" })) : local.map(l => ({ agg: l.result.aggregateScore, chance: l.result.topCourses[0]?.admissionChance ?? 0, label: l.label }));
      setCount(merged.length);
      if (merged.length) {
        setAvgAgg(merged.reduce((a,b) => a + b.agg, 0) / merged.length);
        setAvgChance(merged.reduce((a,b) => a + b.chance, 0) / merged.length);
        setBars(merged.slice(0, 8).map(m => ({ label: m.label, value: m.agg })));
      }
      setLoading(false);
    })();
  }, [user?.id]);

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-16 pb-20">
        <h1 className="font-display text-4xl font-semibold">My <span className="text-gradient">insights</span></h1>
        <p className="mt-3 text-muted-foreground">{user ? `${user.email} · analytics across your saved predictions` : "Sign in to sync analytics — showing device history meanwhile."}</p>
        {loading ? <div className="glass mt-10 animate-pulse rounded-3xl p-10 text-center text-muted-foreground">Loading…</div> : count === 0 ? (
          <div className="glass mt-10 rounded-3xl p-10 text-center">
            <GraduationCap className="mx-auto h-8 w-8 text-primary" />
            <h2 className="mt-3 font-display text-2xl font-semibold">No predictions yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Run a prediction and your stats will appear here.</p>
            <Link to="/predictor" className="btn-futur mt-6 inline-flex rounded-full px-4 sm:px-6 py-3 text-sm font-semibold text-white">Run predictor</Link>
          </div>
        ) : (
          <>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              <div className="glass rounded-3xl p-6"><div className="text-xs uppercase tracking-widest text-muted-foreground">Total predictions</div><div className="mt-2 font-display text-4xl font-bold">{count}</div></div>
              <div className="glass rounded-3xl p-6"><div className="text-xs uppercase tracking-widest text-muted-foreground">Avg aggregate</div><div className="mt-2 font-display text-4xl font-bold">{avgAgg?.toFixed(1)}<span className="text-lg text-muted-foreground">/100</span></div></div>
              <div className="glass rounded-3xl p-6"><div className="text-xs uppercase tracking-widest text-muted-foreground">Avg top-course chance</div><div className="mt-2 font-display text-4xl font-bold">{avgChance?.toFixed(0)}<span className="text-lg text-muted-foreground">%</span></div></div>
            </div>
            <div className="glass mt-6 rounded-3xl p-6">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><TrendingUp className="h-4 w-4 text-primary" /> Recent aggregates</h2>
              <div className="mt-5 space-y-3">
                {bars.map((b, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-40 truncate text-xs text-muted-foreground">{b.label}</div>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500" style={{ width: `${Math.min(100, b.value)}%` }} /></div>
                    <div className="w-12 text-right font-display text-sm">{b.value.toFixed(1)}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
