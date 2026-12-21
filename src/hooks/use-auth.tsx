import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { PRESENCE_HEARTBEAT_MS } from "@/lib/presence";

type AuthCtx = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx>({ user: null, session: null, loading: true, signOut: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Every auth change updates the session — including sign-out, which the
    // first-arrival guard used to swallow, leaving the header greeting a
    // signed-out user until a reload.
    let authEventSeen = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => {
      authEventSeen = true;
      setSession(s);
      setLoading(false);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (authEventSeen) return;
      setSession(data.session);
      setLoading(false);
    }).catch(() => {
      if (!authEventSeen) setLoading(false);
    });
    const t = setTimeout(() => setLoading(false), 5000);
    return () => { clearTimeout(t); subscription.unsubscribe(); };
  }, []);

  // Presence heartbeat (21 Dec 2026): while signed in anywhere on the
  // site, stamp our own profiles.last_seen_at now and then every
  // PRESENCE_HEARTBEAT_MS (60s), plus on tab visibility/focus returns.
  // Readers derive "Active now" from a stamp fresher than 3 minutes
  // (src/lib/presence.ts), so a throttled background tab does not
  // flicker. Failures are swallowed: presence must never break auth
  // or chat, and before the last_seen_at migration lands this no-ops.
  const heartbeatUserId = session?.user?.id;
  useEffect(() => {
    if (!heartbeatUserId) return;
    let alive = true;
    const beat = async () => {
      try {
        await supabase
          .from("profiles")
          .update({ last_seen_at: new Date().toISOString() } as any)
          .eq("id", heartbeatUserId);
      } catch {
        // Presence is best-effort only.
      }
    };
    void beat();
    const id = setInterval(() => { if (alive) void beat(); }, PRESENCE_HEARTBEAT_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void beat(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [heartbeatUserId]);

  return (
    <Ctx.Provider
      value={{
        user: session?.user ?? null,
        session,
        loading,
        signOut: async () => {
          // Presence: stamp NULL before signing out so we read as
          // "Not active now" straight away instead of lingering fresh
          // for up to the 3-minute window. Best-effort only.
          const uid = session?.user?.id;
          if (uid) {
            try {
              await supabase
                .from("profiles")
                .update({ last_seen_at: null } as any)
                .eq("id", uid);
            } catch {}
          }
          try {
            await supabase.auth.signOut();
          } finally {
            setSession(null);
          }
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
