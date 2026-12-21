import { createFileRoute } from "@tanstack/react-router";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: pageMeta({ title: "Help, FAQ & Contact | Augur.edu", description: "FAQs on predictions, CGPA, payments and how to reach support.", path: "/help" }),
    links: canonical("/help"),
  }),
  component: Page,
});

function Page() {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-16 pb-20">
        <h1 className="font-display text-4xl font-semibold">Help & contact</h1>
        <div className="glass mt-8 rounded-3xl p-8 space-y-4 text-sm leading-relaxed text-muted-foreground">

          <p><strong className="text-white">How accurate are predictions?</strong> They apply each school's published formula and recent cutoffs. Treat them as a strong guide, not a guarantee.</p>
          <p><strong className="text-white">How do I pay?</strong> Choose a plan on the Pricing page. Paystack (test mode in this build) or bank transfer to the Opay details shown there — include your AUG reference code in the narration so we can match it fast.</p>
          <p><strong className="text-white">Can guests use everything?</strong> Yes — Predictor, Quiz and Course notes work without sign-in. Sign in to save history, unlock AI explanations and track progress.</p>
          <p><strong className="text-white">Contact support:</strong> email ayindeadebola9@gmail.com with your account email and reference code (if you paid). We reply within 1-2 business days.</p>
          <p><strong className="text-white">How do I delete my data?</strong> Delete saved predictions anytime from your profile. To delete your account and associated data yourself, use Settings → Your data → “Delete account permanently” and type DELETE. If that fails, email support from your account email.</p>
          <p><strong className="text-white">Keyboard tips:</strong> use the search bar in the header to jump to tools, and Ask Augur (bottom-right) for quick help on any page.</p>

        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
