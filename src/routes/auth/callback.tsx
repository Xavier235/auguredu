import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sparkles, Loader2, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { pageMeta, canonical } from "@/lib/seo";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({
    meta: pageMeta({ title: "Signing you in · Augur.edu", path: "/auth/callback" }),
    links: canonical("/auth/callback"),
  }),
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"loading" | "error">("loading");
  const [message, setMessage] = useState("Signing you in…");

  useEffect(() => {
    let cancelled = false;
    async function run() {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          if (!cancelled) {
            setStatus("error");
            setMessage(error.message || "We couldn't complete sign-in. Please try again.");
          }
          return;
        }
      } else if (window.location.hash.includes("access_token")) {
        const { data } = await supabase.auth.getSession();
        if (!data.session) await new Promise((r) => setTimeout(r, 800));
      }
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        if (!cancelled) navigate({ to: "/" });
      } else {
        await new Promise((r) => setTimeout(r, 1200));
        const retry = await supabase.auth.getSession();
        if (retry.data.session) {
          if (!cancelled) navigate({ to: "/" });
        } else if (!cancelled) {
          setStatus("error");
          setMessage("Sign-in didn't complete. Your account may need its Site URL / Redirect URL added in the Supabase dashboard — please try again shortly.");
        }
      }
    }
    run();
    return () => { cancelled = true; };
  }, [navigate]);

  return (
    <main className="min-h-screen bg-background bg-radial-aurora flex items-center justify-center px-4 sm:px-6 py-20">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-accent glow-primary">
          <Sparkles className="h-5 w-5 text-primary-foreground" />
        </div>
        {status === "loading" ? (
          <>
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
            <p className="mt-4 text-sm text-muted-foreground">{message}</p>
          </>
        ) : (
          <>
            <div className="flex items-start justify-center gap-2 text-destructive">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="text-sm">{message}</p>
            </div>
            <Button className="mt-6" onClick={() => navigate({ to: "/auth" })}>
              Back to sign in
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
