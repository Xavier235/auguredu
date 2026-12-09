import { createFileRoute } from "@tanstack/react-router";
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

          <p>We store only what you need: your account email (via Supabase/Google sign-in), your profile details, saved predictions and study activity, so we can personalise your dashboard and history.</p>
          <p>Support messages and payment receipts (e.g. bank transfer confirmations) are used only to activate your plan and help you.</p>
          <p>You can delete saved predictions anytime from your profile, and request account deletion by contacting support. We do not sell your data.</p>
          <p>Analytics: basic usage counts help us improve the product. Local quiz/planner history stays on your device unless you sign in.</p>

        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
