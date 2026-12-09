import { pageMeta, canonical } from "@/lib/seo";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Loader2 } from "lucide-react";

// Home-preview has moved to live /. /home-preview redirects to / so every old sample link keeps working instead of 404ing.
export const Route = createFileRoute("/home-preview")({
  head: () => ({
    meta: pageMeta({
      title: "Augur.edu — Your grades, without the guesswork",
      description:
        "Course notes, AI study buddies, past questions, homework boards and admission + CGPA predictions for Nigerian students. Free to start.",
      path: "/",
    }),
    links: canonical("/"),
  }),

  component: HomePreviewRedirect,
});

function HomePreviewRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    navigate({ to: "/", replace: true });
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <h1 className="mt-4 font-display text-2xl font-bold">We moved to the home page</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The preview is now live at Augur home — taking you there.
        </p>
        <Link to="/" className="mt-6 rounded-full bg-primary px-4 sm:px-6 py-2.5 text-sm font-semibold text-primary-foreground">
          Go to home
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
