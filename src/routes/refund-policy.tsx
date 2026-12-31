import { createFileRoute } from "@tanstack/react-router";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const Route = createFileRoute("/refund-policy")({
  head: () => ({
    meta: pageMeta({ title: "Refund Policy | Augur.edu", description: "When AugurEdu refunds duplicate charges or paid access that did not activate.", path: "/refund-policy" }),
    links: canonical("/refund-policy"),
  }),
  component: Page,
});

function Page() {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-16 pb-20">
        <h1 className="font-display text-4xl font-semibold">Refund policy</h1>
        <div className="glass mt-8 rounded-3xl p-8 space-y-4 text-sm leading-relaxed text-muted-foreground">

          <p>Last updated: 1 January 2027</p>
          <p>Email <a href="mailto:ayindeadebola9@gmail.com" className="underline hover:text-cyan-200">ayindeadebola9@gmail.com</a> from your account email within 7 days if you are charged twice, or if Premium, points or a paid note does not activate after payment is confirmed.</p>
          <p>Already-used Premium, points or downloads are not refundable.</p>
          <p>No fee is deducted by AugurEdu for an approved refund.</p>
          <p>Approved refunds are returned to the original payment method or bank account after verification. Paystack refunds then follow the Paystack timeline, and bank-transfer refunds start after the transfer receipt is verified.</p>

        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
