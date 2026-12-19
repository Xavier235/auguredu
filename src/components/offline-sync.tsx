import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { flushPredictionOutbox } from "@/lib/prediction-outbox";

/**
 * Flushes the predictor outbox (device-local saves made offline)
 * when the app loads with a session and whenever connectivity
 * returns. Only predictor saves are queued — nothing else.
 */
export function OfflineSync() {
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const run = () => {
      flushPredictionOutbox(userId, async (payload) => {
        const { error } = await supabase.from("predictions").insert(payload as never);
        return !error;
      }).catch(() => {});
    };
    run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [userId]);

  return null;
}
