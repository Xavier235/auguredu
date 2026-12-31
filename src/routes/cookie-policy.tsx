import { createFileRoute } from "@tanstack/react-router";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const Route = createFileRoute("/cookie-policy")({
  head: () => ({
    meta: pageMeta({ title: "Cookie Policy | Augur.edu", description: "How AugurEdu uses Microsoft Clarity analytics and strictly necessary storage.", path: "/cookie-policy" }),
    links: canonical("/cookie-policy"),
  }),
  component: Page,
});

function Page() {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-16 pb-20">
        <h1 className="font-display text-4xl font-semibold">Cookie policy</h1>
        <div className="glass mt-8 rounded-3xl p-8 space-y-4 text-sm leading-relaxed text-muted-foreground">

          <p>Last updated: 1 January 2027</p>
          <p>We use Microsoft Clarity, an analytics tool, to see how visitors use AugurEdu through session recordings and heatmaps. Clarity may set cookies or similar storage for this, and it starts only after you acknowledge the cookie notice. We do not use advertising cookies.</p>
          <p>We also use strictly necessary storage: the sidebar_state cookie to remember your sidebar, and Supabase Auth storage to keep you signed in.</p>

        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
