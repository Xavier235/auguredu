import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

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

  return (
    <Ctx.Provider
      value={{
        user: session?.user ?? null,
        session,
        loading,
        signOut: async () => {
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
