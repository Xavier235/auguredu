import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useServerFn } from "@tanstack/react-start";
import { isAdmin, getAdminStats, setUserTier } from "@/lib/admin.functions";
import { moderateExistingChats } from "@/lib/moderation.functions";
import { formatNaira, tierLabel } from "@/lib/payments-config";
import { toast } from "sonner";
import { Loader2, ShieldAlert, Users, Crown, Banknote, TrendingUp } from "lucide-react";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid } from "recharts";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin — Augur.edu" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: AdminPage,
});

const chartConfig = { signups: { label: "Signups", color: "var(--color-signups)" } } satisfies ChartConfig;

function AdminPage() {
  const { user, loading } = useAuth();
  const check = useServerFn(isAdmin);
  const stats = useServerFn(getAdminStats);
  const setTier = useServerFn(setUserTier);
  const sweep = useServerFn(moderateExistingChats);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [data, setData] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [sweepResult, setSweepResult] = useState<any | null>(null);
  const [statsError, setStatsError] = useState("");
  const [months, setMonths] = useState<Record<string, number | "">>({});

  const loadStats = () =>
    stats()
      .then((r: any) => { setData(r); setStatsError(""); })
      .catch((e: any) => setStatsError(e?.message || "Failed to load stats"));

  useEffect(() => {
    if (loading) return;
    if (!user) return;
    check().then((r: any) => setAllowed(r.admin)).catch(() => setAllowed(false));
  }, [user?.id, loading]);

  useEffect(() => {
    if (allowed) loadStats();
  }, [allowed]);

  const refresh = () => loadStats();

  const grant = async (userId: string, tier: "pro" | "lecturer" | "free") => {
    const m = months[userId];
    const monthsVal = tier === "free" ? null : (m === "" || m == null ? null : Number(m));
    // Fix: months state may be number | ""
    const payloadMonths = tier === "free" ? null : (m === "" ? null : m == null ? null : Number(m));
    setBusy(true);
    try {
      await setTier({ data: { userId, tier, months: payloadMonths } });
      toast.success(tier === "free" ? "Premium revoked" : `Granted ${tier === "lecturer" ? "Professor" : "Basic"}`);
      refresh();
    } catch (e: any) { toast.error(e?.message || "Action failed"); }
    setBusy(false);
  };

  const runSweep = async () => {
    setSweeping(true);
    try {
      const r: any = await sweep();
      setSweepResult(r);
      toast.success(r?.deleted ? `Unsent ${r.deleted} 18+ message(s)` : "Sweep complete - nothing to unsend");
    } catch (e: any) {
      toast.error(e?.message || "Sweep failed");
    }
    setSweeping(false);
  };

  const location = useLocation();
  if (location.pathname.startsWith("/admin/payments")) return <Outlet />;

  if (loading || allowed === null) {
    return (
      <div className="min-h-screen bg-background"><SiteHeader /><main className="mx-auto max-w-md px-4 py-20 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" /></main><SiteFooter /></div>
    );
  }
  if (!user) {
    return (
      <div className="min-h-screen bg-background"><SiteHeader /><main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="mb-2 font-display text-2xl font-bold">Sign in required</h1><a href="/auth" className="underline">Sign in</a></main><SiteFooter /></div>
    );
  }
  if (!allowed) {
    return (
      <div className="min-h-screen bg-background"><SiteHeader /><main className="mx-auto max-w-md px-4 py-20 text-center"><ShieldAlert className="mx-auto mb-3 h-10 w-10 text-amber-400" /><h1 className="mb-2 font-display text-2xl font-bold">Access denied</h1><p className="text-sm text-muted-foreground">This page is owner-only.</p></main><SiteFooter /></div>
    );
  }
  if (!data) {
    if (statsError) {
      return (
        <div className="min-h-screen bg-background"><SiteHeader /><main className="mx-auto max-w-md px-4 py-20 text-center"><p className="mb-4 text-sm text-muted-foreground">Admin stats could not load — {statsError}</p><button type="button" onClick={refresh} className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Retry</button></main><SiteFooter /></div>
      );
    }
    return (
      <div className="min-h-screen bg-background"><SiteHeader /><main className="mx-auto max-w-md px-4 py-20 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" /></main><SiteFooter /></div>
    );
  }

  const cards = [
    { icon: Users, label: "Total users", value: String(data.totalUsers), sub: `${data.signupsLast7} in last 7 days` },
    { icon: Crown, label: "Premium active", value: String(data.premiumActive), sub: tierLabel("pro") + " / " + tierLabel("lecturer") },
    { icon: Banknote, label: "Revenue (approved)", value: formatNaira(data.revenueNaira), sub: "Verified via payment_requests" },
    { icon: TrendingUp, label: "Signups (7d)", value: String(data.signupsLast7), sub: "Across all plans" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground"><SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6"><h1 className="font-display text-3xl font-bold">Admin dashboard</h1><p className="text-sm text-muted-foreground">Owner-only overview · Augur.edu performance</p></div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <div key={c.label} className="glass augur-stat-card rounded-3xl p-5">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary"><c.icon className="h-5 w-5" /></span>
                <div className="min-w-0 text-xs text-muted-foreground">{c.label}</div>
              </div>
              <div className="mt-3 font-display text-3xl font-bold leading-tight [overflow-wrap:anywhere]">{c.value}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{c.sub}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 glass rounded-3xl p-6">
          <h2 className="font-display text-lg font-semibold">Chat safety sweep</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Reads recent Augur AI, Professor, DM and group messages and pictures. Anything 18+ already sent is unsent (deleted) here, and the sender gets a strike: a week-long chat ban first, a month second, permanent on the third. An automatic hourly scan runs this same sweep in the background too — this button just runs it right now.
          </p>
          <button disabled={sweeping} onClick={runSweep} className="mt-3 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {sweeping ? "Scanning chats…" : "Scan and unsend 18+ messages"}
          </button>
          {sweepResult ? (
            <p className="mt-3 text-sm">
              Scanned {sweepResult.scanned} messages · unsent {sweepResult.deleted} ({sweepResult.deletedText} text, {sweepResult.deletedImage} pictures) · checked {sweepResult.imagesChecked} pictures · struck {sweepResult.usersStruck} user(s)
              {sweepResult.skippedImageChecks ? ` · ${sweepResult.skippedImageChecks} picture check(s) skipped (per-run budget)` : ""}
            </p>
          ) : null}
        </div>

        <div className="mt-6 glass rounded-3xl p-6">
          <h2 className="mb-3 font-display text-lg font-semibold">Daily signups — last 7 days</h2>
          <ChartContainer config={chartConfig} className="h-[220px] w-full">
            <AreaChart data={data.daily}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area dataKey="signups" fill="var(--color-signups)" fillOpacity={0.3} stroke="var(--color-signups)" />
            </AreaChart>
          </ChartContainer>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="glass rounded-3xl p-6">
            <h2 className="font-display text-lg font-semibold">Recent payments</h2>
            <div className="mt-4 space-y-2">
              {data.recentPayments?.length ? data.recentPayments.map((p: any) => (
                <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-background/40 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{formatNaira(p.amount_naira)} · {p.plan}</div>
                    <div className="text-[11px] text-muted-foreground">{p.reference_code || "—"} · {new Date(p.created_at).toLocaleDateString()}</div>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${p.status === "approved" ? "border-emerald-500/40 text-emerald-300" : p.status === "rejected" ? "border-rose-500/40 text-rose-300" : "border-amber-500/40 text-amber-300"}`}>{p.status}</span>
                </div>
              )) : <p className="text-sm text-muted-foreground">No payments yet.</p>}
            </div>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="font-display text-lg font-semibold">Recent users — manage premium</h2>
            <div className="mt-4 space-y-3">
              {data.recentUsers?.map((u: any) => (
                <div key={u.id} className="rounded-2xl border border-border/50 bg-background/40 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-medium">{u.display_name || "Student"} <span className="text-muted-foreground">· {u.school || "—"}</span></div>
                    <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[11px]">{tierLabel(u.subscription_tier)}{u.subscription_expires_at ? ` until ${new Date(u.subscription_expires_at).toLocaleDateString()}` : u.subscription_tier !== "free" ? " · lifetime" : ""}</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground">Joined {new Date(u.created_at).toLocaleDateString()} · {u.id.slice(0, 8)}…</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select aria-label={`Subscription length for ${u.display_name || "Student"}`} value={months[u.id] ?? ""} onChange={(e) => setMonths((m) => ({ ...m, [u.id]: e.target.value === "" ? "" : Number(e.target.value) }))} className="rounded-full border border-border bg-background px-3 py-1.5 text-xs">
                      <option value="">Lifetime / none</option><option value="1">1 month</option><option value="3">3 months</option><option value="12">12 months</option>
                    </select>
                    <button disabled={busy} onClick={() => grant(u.id, "pro")} className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">Grant Basic</button>
                    <button disabled={busy} onClick={() => grant(u.id, "lecturer")} className="rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Grant Professor</button>
                    <button disabled={busy} onClick={() => grant(u.id, "free")} className="ml-auto rounded-full border border-rose-500/40 px-3 py-1.5 text-xs text-rose-300 disabled:opacity-50">Revoke</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
