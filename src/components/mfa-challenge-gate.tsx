import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, ShieldCheck, LogOut } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot, useCodeEntryFeedback } from "@/components/ui/input-otp";
import { friendlyMfaError, isValidTotpCode, needsMfaChallenge, normalizeTotpCode } from "@/lib/mfa";

/**
 * Global sign-in gate for accounts with a verified TOTP factor.
 * Covers every sign-in path (password, Google, magic link, OAuth callback)
 * in one place: when Supabase says this session is aal1 but the account
 * requires aal2 and a verified factor exists, ask for the code before
 * the app is used. Accounts without a verified factor are never gated.
 * If the assurance check itself fails (offline/provider hiccup) the gate
 * stays out of the way rather than locking the user out.
 */
export function MfaChallengeGate() {
  const { session, loading, signOut } = useAuth();
  const [gated, setGated] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const feedback = useCodeEntryFeedback();
  const checkedFor = useRef<string | null>(null);

  const check = useCallback(async (accessToken: string) => {
    const [{ data: aal, error: aalErr }, { data: factorsData, error: fErr }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);
    if (aalErr || fErr || !aal) {
      setGated(false);
      checkedFor.current = accessToken;
      return;
    }
    const needs = needsMfaChallenge(aal, (factorsData?.all ?? []) as never[]);
    checkedFor.current = accessToken;
    setGated(needs);
    if (needs) setCode("");
  }, []);

  useEffect(() => {
    if (loading || !session) {
      setGated(false);
      checkedFor.current = null;
      return;
    }
    const token = session.access_token;
    if (checkedFor.current === token) return;
    let cancelled = false;
    (async () => {
      const [{ data: aal, error: aalErr }, { data: factorsData, error: fErr }] = await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors(),
      ]);
      if (cancelled) return;
      checkedFor.current = token;
      if (aalErr || fErr || !aal) return; // fail open: never trap the user on a check error
      setGated(needsMfaChallenge(aal, (factorsData?.all ?? []) as never[]));
    })();
    return () => { cancelled = true; };
  }, [session, loading]);

  const verify = async () => {
    if (!isValidTotpCode(code)) {
      feedback.trigger();
      toast.error("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    try {
      const { data: factorsData } = await supabase.auth.mfa.listFactors();
      const factor = (factorsData?.all ?? []).find(
        (f: any) => f.factor_type === "totp" && f.status === "verified",
      ) as any;
      if (!factor) {
        setGated(false);
        return;
      }
      const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (cErr || !challenge) throw cErr ?? new Error("challenge failed");
      const { error } = await supabase.auth.mfa.verify({
        factorId: factor.id,
        challengeId: challenge.id,
        code: normalizeTotpCode(code),
      });
      if (error) throw error;
      toast.success("Signed in — two-factor confirmed");
      feedback.reset();
      setCode("");
      // force a recheck with the refreshed token
      checkedFor.current = null;
      const { data: fresh } = await supabase.auth.getSession();
      if (fresh.session?.access_token && fresh.session.access_token !== session?.access_token) {
        // token change triggers the effect recheck which clears the gate at aal2
        void check(fresh.session.access_token);
      } else {
        setGated(false);
      }
    } catch (e) {
      feedback.trigger();
      toast.error(friendlyMfaError(e instanceof Error ? e.message : undefined));
    } finally {
      setBusy(false);
    }
  };

  if (!gated) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-background/80 px-4 backdrop-blur-sm" role="dialog" aria-label="Two-factor sign-in check">
      <div className="glass-strong row-enter w-full max-w-sm rounded-3xl p-6">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-accent">
          <ShieldCheck className="h-5 w-5 text-primary-foreground" />
        </div>
        <h2 className="text-center font-display text-lg font-semibold">Confirm it's you</h2>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          Enter the 6-digit code from your authenticator app to finish signing in.
        </p>
        <div className={`mt-5 flex justify-center${feedback.error ? " augur-otp-error" : ""}${feedback.shaking ? " augur-shake" : ""}`}>
          <InputOTP
            maxLength={6}
            value={code}
            disabled={busy}
            autoComplete="one-time-code"
            onChange={(v) => { setCode(normalizeTotpCode(v)); feedback.clear(); }}
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
            </InputOTPGroup>
            <InputOTPSeparator />
            <InputOTPGroup>
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        {feedback.error && (
          <p className="mt-2 text-center text-xs text-destructive">
            Check the 6 digits and try again.
          </p>
        )}
        <Button className="mt-5 w-full" disabled={busy} onClick={() => void verify()}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {busy ? "Checking…" : "Verify and continue"}
        </Button>
        <Button
          variant="ghost"
          className="mt-1 w-full text-muted-foreground"
          disabled={busy}
          onClick={async () => { setGated(false); await signOut(); }}
        >
          <LogOut className="mr-2 h-4 w-4" /> Sign out instead
        </Button>
      </div>
    </div>
  );
}
