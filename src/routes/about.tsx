import { createFileRoute } from "@tanstack/react-router";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: pageMeta({ title: "About Augur.edu — Nigerian academic predictor", description: "Augur.edu predicts admission chances, forecasts CGPA and helps you study with an AI buddy.", path: "/about" }),
    links: canonical("/about"),
  }),
  component: Page,
});

function Page() {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-16 pb-20">
        <h1 className="font-display text-4xl font-semibold">About Augur.edu</h1>
        <div className="glass mt-8 rounded-3xl p-8 space-y-4 text-sm leading-relaxed text-muted-foreground">

          <p>Augur.edu helps Nigerian students make honest academic decisions: predict university admission chances from JAMB/Post-UTME/O'Level scores, forecast CGPA from CA + exam marks, and practise JAMB/WAEC/NECO questions with instant explanations.</p>
          <p>Predictions use each university's published screening formula and recent cutoffs. They are statistical guidance — not a guarantee and not an official admission result. Always confirm with the university brochure for your admission year.</p>
          <p>Built for learners in Lagos and across Nigeria, with free tools for everyone and Premium plans for deeper help.</p>

        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
