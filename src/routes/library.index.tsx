import { pageMeta, canonical } from "@/lib/seo";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Loader2 } from "lucide-react";

// Library has merged into Course Notes. /library now redirects to /courses
// so every old library link keeps working instead of 404ing.
export const Route = createFileRoute("/library/")({
  head: () => ({
    meta: pageMeta({
      title: "Course Notes & Library — NUC Courses | Augur.edu",
      description:
        "The Library has merged into Course Notes: search NUC course codes, read full notes, flashcards and quizzes in one place.",
      path: "/courses",
    }),
    links: canonical("/courses"),
  }),

  component: LibraryRedirect,
});

function LibraryRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    navigate({ to: "/courses", replace: true });
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <h1 className="mt-4 font-display text-2xl font-bold">The Library moved to Course Notes</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Library and Course Notes are now one page — taking you there.
        </p>
        <Link to="/courses" className="mt-6 rounded-full bg-primary px-4 sm:px-6 py-2.5 text-sm font-semibold text-primary-foreground">
          Go to Course Notes
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
