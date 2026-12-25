import { pageMeta, canonical } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { PLANS, PlanId, formatNaira, isValidReferral, monthlyEquivalent, priceFor } from "@/lib/payments-config";
import { PaystackButton } from "@/components/paystack-button";
import { Crown, Check, ShieldCheck } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHero } from "@/components/page-hero";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: pageMeta({
      title: "Pricing — AugurEdu Premium",
      description: "Upgrade to Augur Basic or Professor. Pay in Naira with Paystack (card, transfer, USSD) or bank transfer.",
      path: "/pricing",
    }),
    links: canonical("/pricing"),
  }),
  component: PricingPage,
});

function PricingPage() {
  const { user, loading } = useAuth();
  const [plan, setPlan] = useState<PlanId>("pro_monthly");
  const [referral, setReferral] = useState("");
  const referralOk = isValidReferral(referral);
  const selected = PLANS[plan];

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <main className="mx-auto max-w-5xl px-4 py-10">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="mt-4 h-4 w-full max-w-md" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-40 rounded-2xl" />
            ))}
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="page-enter relative min-h-screen bg-background text-foreground"><div className="pointer-events-none absolute inset-0 overflow-hidden"><div className="orb orb-float left-[-90px] top-0 h-[340px] w-[340px] bg-cyan-400/15" /><div className="orb orb-float-slow right-[-110px] top-10 h-[360px] w-[360px] bg-violet-500/20" /><div className="absolute inset-0 bg-grid opacity-50" /></div>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <PageHero
          eyebrow="Pay in Naira via Paystack — card · transfer · USSD"
          title={<>Unlock <span className="text-gradient">Premium</span></>}
          lede={<>Start free, upgrade when you&apos;re ready. Instant activation with Paystack, or classic bank transfer on the upgrade page.</>}
        />

        {!user && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-primary/30 bg-primary/10 p-4">
            <p className="text-sm">
              <span className="font-semibold">Sign in to pay</span> — your subscription is tied to your account.
            </p>
            <Link
              to="/auth"
              className="shrink-0 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-95"
            >
              Sign in
            </Link>
          </div>
        )}

        {/* Plans */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(PLANS) as PlanId[]).map((id) => {
            const p = PLANS[id];
            const active = plan === id;
            const price = priceFor(id, referral);
            return (
              <button
                key={id}
                onClick={() => setPlan(id)}
                className={`card-hover group glass relative rounded-3xl p-5 text-left transition-all duration-200 ${
                  active ? "glow-border shadow-[0_0_40px_-8px_rgba(34,211,238,0.7)]" : "hover:border-cyan-300/40 hover:shadow-[0_20px_44px_-16px_rgba(34,211,238,0.4)]"
                }`}
              >
                {p.featured && (
                  <span className="absolute -top-3 left-4 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground">
                    <Crown className="h-3 w-3" /> Popular
                  </span>
                )}
                <div className="font-display text-sm font-semibold">{p.name}</div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="font-display text-3xl font-bold tabular-nums">{formatNaira(price)}</span>
                  <span className="text-xs text-muted-foreground">/{p.period}</span>
                </div>
                {referralOk && price < p.priceNaira && (
                  <div className="mt-1 text-xs text-emerald-400 line-through tabular-nums">{formatNaira(p.priceNaira)}</div>
                )}
                {p.period === "year" && (
                  <div className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {price % 12 === 0 ? "" : "≈ "}
                    {formatNaira(monthlyEquivalent(price))} per month
                  </div>
                )}
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{p.blurb}</p>
                <ul className="mt-4 space-y-1.5">
                  {p.perks.slice(0, 4).map((perk) => (
                    <li key={perk} className="flex gap-2 text-xs text-muted-foreground">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      {perk}
                    </li>
                  ))}
                </ul>
                <div
                  className={`mt-5 rounded-full px-3 py-2 text-center text-sm font-medium transition-all ${
                    active ? "bg-primary text-primary-foreground" : "bg-secondary group-hover:bg-primary/80 group-hover:text-primary-foreground"
                  }`}
                >
                  {active ? "Selected" : "Select"}
                </div>
              </button>
            );
          })}
        </div>

        {/* Referral + Checkout */}
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="glass rounded-3xl p-6">
            <h2 className="font-display text-xl font-semibold">Have a referral code?</h2>
            <p className="mt-1 text-sm text-muted-foreground">Enter it for 60% off selected plans.</p>
            <div className="mt-4 flex gap-2">
              <input aria-label="Referral code"
                value={referral}
                onChange={(e) => setReferral(e.target.value)}
                placeholder="Enter code"
                className="h-10 flex-1 rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:ring-2 focus:ring-ring"
              />
              <button className="h-10 rounded-xl bg-secondary px-4 text-sm font-medium transition-all hover:bg-secondary/80 active:scale-95">
                Apply
              </button>
            </div>
            {referralOk && <p className="mt-2 text-sm text-emerald-400">✓ Referral applied — 60% off</p>}

            <div className="mt-6 border-t border-border/50 pt-5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{selected.name}</span>
                <span className="font-semibold">{formatNaira(priceFor(plan, referral))}</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Amount in kobo: {Math.round(priceFor(plan, referral) * 100).toLocaleString()} · NGN
              </p>
              <div className="mt-5">
                {user ? (
                  <PaystackButton planId={plan} referralCode={referral || undefined} size="lg" className="w-full" />
                ) : (
                  <Link
                    to="/auth"
                    className="flex w-full items-center justify-center rounded-xl bg-primary py-3 text-sm font-medium text-primary-foreground transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]"
                  >
                    Sign in to pay securely
                  </Link>
                )}
              </div>
            </div>
          </div>

          <div className="glass rounded-3xl p-6">
            <h2 className="font-display text-xl font-semibold">Prefer bank transfer?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Classic Opay transfer + receipt upload. Activation usually within a few hours.
            </p>
            <div className="mt-5 space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border border-border/60 p-4">
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
                <div>
                  <div className="text-sm font-semibold">Verified Opay account</div>
                  <div className="text-xs text-muted-foreground">See details on the upgrade page</div>
                </div>
              </div>
              <Link
                to="/upgrade"
                className="flex w-full items-center justify-center rounded-xl border border-input bg-background py-3 text-sm font-medium transition-all hover:bg-accent active:scale-[0.98]"
              >
                Go to bank transfer
              </Link>
              <p className="text-xs text-muted-foreground">
                Both methods unlock the same plans. Paystack is instant; transfer needs manual receipt review.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2 text-center text-[11px] text-muted-foreground">
              <div className="rounded-xl bg-secondary/60 px-2 py-3">Card</div>
              <div className="rounded-xl bg-secondary/60 px-2 py-3">Bank Transfer</div>
              <div className="rounded-xl bg-secondary/60 px-2 py-3">USSD</div>
            </div>
          </div>
        </div>

        {/* Trust strip */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
          <span className="rounded-full border border-border px-3 py-1.5">Secured by Paystack</span>
          <span className="rounded-full border border-border px-3 py-1.5">Nigeria-first: Paystack instant or Opay bank transfer</span>
          <span className="rounded-full border border-border px-3 py-1.5">Instant activation</span>
          <span className="rounded-full border border-border px-3 py-1.5">Naira pricing · Nigeria-first</span>
          <span className="rounded-full border border-border px-3 py-1.5">Free: 2,000-pt starter + 300 pts/month for Notes Market</span>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-primary">Premium: 2,500 pts/month for Notes Market — 1 pt = ₦1 (₦2,000 note = 2,000 pts, ₦800 note = 800 pts), sellers paid in Naira · one purchase covers 5 people in your group</span>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
