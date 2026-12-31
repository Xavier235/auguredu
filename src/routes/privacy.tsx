import { createFileRoute, Link } from "@tanstack/react-router";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: pageMeta({ title: "Privacy Policy | Augur.edu", description: "How Augur.edu handles your account, scores and study data.", path: "/privacy" }),
    links: canonical("/privacy"),
  }),
  component: Page,
});

function Page() {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-16 pb-20">
        <h1 className="font-display text-4xl font-semibold">Privacy policy</h1>
        <div className="glass mt-8 rounded-3xl p-8 space-y-4 text-sm leading-relaxed text-muted-foreground">

          <p>Last updated: 1 January 2027</p>
          <p>We store your account email (via Supabase/Google sign-in), profile details, saved predictions, study activity, support messages and payment receipts (such as bank-transfer confirmations) to run your account, personalise your dashboard, activate plans you pay for and help you.</p>
          <p>Your processors are Supabase (account/database/storage), Google sign-in, Microsoft Clarity (analytics), and Paystack or bank transfer for payments you choose. We do not sell your personal data.</p>
          <p>We also use Microsoft Clarity, an analytics tool, to see how visitors use AugurEdu through session recordings and heatmaps. Clarity may set cookies or similar storage for this, and it starts only after you acknowledge the cookie notice. We do not use advertising cookies. See our <Link to="/cookie-policy" className="underline hover:text-cyan-200">Cookie policy</Link> for details.</p>
          <p>Quiz/planner history stays on your device unless you are signed in.</p>
          <p>You can delete saved predictions anytime from your profile, and you can delete your account and its data yourself in Settings → Your data → “Delete account permanently”, or email support from your account email. Contact: <a href="mailto:ayindeadebola9@gmail.com" className="underline hover:text-cyan-200">ayindeadebola9@gmail.com</a>.</p>
          <p>After deletion, we keep only payment records needed for accounts/fraud.</p>
          <p>AugurEdu is for users aged 13 and over. Under-18s should use AugurEdu with a parent/guardian or school permission, and payments should be made with that permission.</p>

        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
