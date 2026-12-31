import { createFileRoute } from "@tanstack/react-router";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: pageMeta({ title: "Terms of Use | Augur.edu", description: "The rules for using Augur.edu predictions, quizzes and premium plans.", path: "/terms" }),
    links: canonical("/terms"),
  }),
  component: Page,
});

function Page() {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-16 pb-20">
        <h1 className="font-display text-4xl font-semibold">Terms of use</h1>
        <div className="glass mt-8 rounded-3xl p-8 space-y-4 text-sm leading-relaxed text-muted-foreground">

          <p>Last updated: 1 January 2027</p>
          <p>Augur.edu provides educational predictions and practice material. Predictions are estimates, not official results from JAMB, WAEC, NECO or any university.</p>
          <p>Quiz questions are original practice items modelled on exam patterns — not past papers — and may differ from live papers.</p>
          <p>Premium plans (payable via Paystack or bank transfer) unlock features per the plan description at purchase. Access activates after payment is confirmed; if you are charged twice or paid access does not activate, see our Refund policy.</p>
          <p>Notes in the marketplace are submitted by sellers and remain their responsibility; check a note before you rely on it.</p>
          <p>AugurEdu may remove content or accounts that break these terms or the law.</p>
          <p>AugurEdu is for users aged 13 and over. Under-18s should use AugurEdu with a parent/guardian or school permission, and payments should be made with that permission.</p>
          <p>You are responsible for verifying cutoffs, deadlines and requirements with official sources before making decisions.</p>

        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
