import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

/**
 * Home greeting — just the time-based greeting + first name.
 * G2 parity (21 Dec, Debola: signed-in students get the same 3D home
 * effects as guests, "so they will not feel left out"): the greeting
 * text itself is unchanged and now sits on the same live tilt surface
 * as the guest hero / quests card, so signed-in home starts with the
 * same lean, cast shadow, sheen and depth layers instead of dropping
 * to flat after sign-in.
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
      <div data-augur-tilt="" className="rounded-3xl border border-border bg-card px-4 py-4 text-card-foreground sm:px-5">
        <p className="augur-depth-mid min-w-0 font-display text-[clamp(1.5rem,6vw,2rem)] font-bold leading-tight text-foreground whitespace-normal break-words [text-wrap:balance]">
          {greeting}, {firstName}
        </p>
      </div>
    </section>
  );
}
