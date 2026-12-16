import { createFileRoute } from "@tanstack/react-router";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const Route = createFileRoute("/cookie-policy")({
  head: () => ({
    meta: pageMeta({ title: "Cookie Policy | Augur.edu", description: "The strictly necessary storage AugurEdu uses, and what it does not use.", path: "/cookie-policy" }),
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

          <p>AugurEdu currently uses strictly necessary storage only: the sidebar_state cookie to remember your sidebar, and Supabase Auth storage to keep you signed in.</p>
          <p>We do not currently use advertising or analytics tracking cookies.</p>
          <p>If analytics or marketing tools are added later, this note will be updated first.</p>

        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
