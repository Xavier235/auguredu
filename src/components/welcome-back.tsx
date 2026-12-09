import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

/**
 * Home greeting — just the time-based greeting + first name.
 * Plain text block, no card chrome.
 */
export function WelcomeBack() {
  const { user } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!user) return;
    const metaName =
      (user.user_metadata as any)?.full_name ||
      (user.user_metadata as any)?.name ||
      "";
    const emailName = (user.email || "")
      .split("@")[0]
      ?.replace(/[._-]+/g, " ")
      .trim();
    setDisplayName(
      String(metaName || emailName || "there").split(/\s+/)[0] || "there"
    );
    (async () => {
      try {
        const { data: prof } = await Promise.race([
          supabase
            .from("profiles")
            .select("display_name")
            .eq("id", user.id)
            .maybeSingle(),
          new Promise<never>((_, rej) =>
            setTimeout(() => rej(new Error("timeout")), 6000)
          ),
        ]);
        const p: any = prof;
        if (p?.display_name) {
          setDisplayName(String(p.display_name).split(/\s+/)[0] || "there");
        }
      } catch {
        /* keep defaults */
      }
    })();
  }, [user?.id]);

  const greeting = useMemo(() => {
    const h = now.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }, [now]);

  if (!user) return null;

  const firstName = (displayName || "there").trim() || "there";

  return (
    <section
      aria-label="Welcome back"
      className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6"
    >
      <p className="min-w-0 font-display text-[clamp(1.5rem,6vw,2rem)] font-bold leading-tight text-foreground whitespace-normal break-words [text-wrap:balance]">
        {greeting}, {firstName}
      </p>
    </section>
  );
}
