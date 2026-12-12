import { supabase } from "@/integrations/supabase/client";

export async function sendMagicLink(email: string) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
  });
  if (error) throw error;
}

/** Legacy Supabase hosted-redirect flow — kept as the fallback only. */
export async function signInWithGoogleDirect() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      skipBrowserRedirect: false,
    },
  });
  if (error) throw error;
}

/*
 * Google sign-in via Google Identity Services (GIS), initiated from
 * AugurEdu's own domain. The popup is hosted by Google, but because
 * it starts on auguredu.com.ng the account chooser says "to continue
 * to AugurEdu" instead of the Supabase project domain. The returned
 * ID token is exchanged with supabase.auth.signInWithIdToken, which
 * creates/matches the same Supabase user as the old redirect flow —
 * existing accounts and sessions keep working.
 *
 * GOOGLE_CLIENT_ID is the *public* OAuth web client ID already
 * configured for the Supabase Google provider (not a secret).
 * VITE_GOOGLE_CLIENT_ID overrides it if set in the environment.
 */
const GOOGLE_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ||
  "635358564227-45a6f5k58r71tmjdjr5pojhjcpauu23n.apps.googleusercontent.com";
const GIS_SRC = "https://accounts.google.com/gsi/client";

type GisPromptNotification = {
  isNotDisplayed: () => boolean;
  isSkippedMoment: () => boolean;
  isDismissedMoment: () => boolean;
  getNotDisplayedReason?: () => string;
  getSkippedReason?: () => string;
};

type GoogleIdentityServices = {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string;
        callback: (response: { credential: string }) => void;
        ux_mode?: string;
        auto_select?: boolean;
        cancel_on_tap_outside?: boolean;
      }) => void;
      prompt: (listener?: (notification: GisPromptNotification) => void) => void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdentityServices;
  }
}

let gisScriptPromise: Promise<void> | null = null;

function loadGisScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gisScriptPromise) {
    gisScriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = GIS_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisScriptPromise = null;
        reject(new Error("Google sign-in failed to load. Please try again."));
      };
      document.head.appendChild(script);
    });
  }
  return gisScriptPromise;
}

export type GoogleSignInOutcome = "signed-in" | "dismissed" | "redirecting";

/**
 * Primary Google sign-in: GIS popup + ID-token exchange.
 * Falls back to the Supabase OAuth redirect if GIS cannot run
 * (script blocked, origin not authorized yet, token rejected).
 * Returns "dismissed" when the user closes/skips the popup so the
 * caller can simply reset its busy state.
 */
export async function signInWithGoogle(): Promise<GoogleSignInOutcome> {
  try {
    await loadGisScript();
    const google = window.google;
    if (!google?.accounts?.id) throw new Error("Google sign-in unavailable");

    return await new Promise<GoogleSignInOutcome>((resolve, reject) => {
      let settled = false;
      google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        auto_select: false,
        cancel_on_tap_outside: true,
        callback: async (response) => {
          if (settled) return;
          settled = true;
          try {
            const { error } = await supabase.auth.signInWithIdToken({
              provider: "google",
              token: response.credential,
            });
            if (error) throw error;
            resolve("signed-in");
          } catch (err) {
            reject(err instanceof Error ? err : new Error("Google sign-in failed"));
          }
        },
      });
      google.accounts.id.prompt((notification) => {
        if (settled) return;
        if (notification.isDismissedMoment()) {
          settled = true;
          resolve("dismissed");
          return;
        }
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          settled = true;
          reject(new Error("Google prompt unavailable"));
        }
      });
    });
  } catch {
    // GIS failed (blocked script, unauthorized origin, rejected token):
    // fall back to the original hosted redirect flow.
    await signInWithGoogleDirect();
    return "redirecting";
  }
}
