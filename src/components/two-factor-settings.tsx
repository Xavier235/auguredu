import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ShieldAlert, Loader2, Trash2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot, useCodeEntryFeedback } from "@/components/ui/input-otp";
import {
  friendlyMfaError,
  isValidTotpCode,
  normalizeTotpCode,
  totpQrImageSrc,
  unverifiedTotpFactors,
  verifiedTotpFactors,
  type MfaFactorLike,
} from "@/lib/mfa";

type EnrollPending = {
  factorId: string;
  qrSrc: string;
  secret: string;
};

function CodeEntry({
  id,
  value,
  onChange,
  disabled,
  error,
  shaking,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: boolean;
  shaking?: boolean;
}) {
  return (
    <div className={`${error ? "augur-otp-error " : ""}${shaking ? "augur-shake" : ""}`}>
    <InputOTP
      id={id}
      maxLength={6}
      value={value}
      disabled={disabled}
      autoComplete="one-time-code"
      onChange={(v) => onChange(normalizeTotpCode(v))}
      containerClassName="justify-start"
    >
      <InputOTPGroup>
        <InputOTPSlot index={0} className="text-base" />
        <InputOTPSlot index={1} className="text-base" />
        <InputOTPSlot index={2} className="text-base" />
      </InputOTPGroup>
      <InputOTPSeparator />
      <InputOTPGroup>
        <InputOTPSlot index={3} className="text-base" />
        <InputOTPSlot index={4} className="text-base" />
        <InputOTPSlot index={5} className="text-base" />
      </InputOTPGroup>
    </InputOTP>
    </div>
  );
}

/**
 * Opt-in TOTP two-factor for AugurEdu user accounts (Supabase Auth MFA).
 * Enrollment data (QR/secret) is kept only in component state for the
 * signed-in owner of the account and cleared as soon as setup confirms.
 */
export function TwoFactorSettings() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [factors, setFactors] = useState<MfaFactorLike[]>([]);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<EnrollPending | null>(null);
  const [enrollCode, setEnrollCode] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [turnOffFor, setTurnOffFor] = useState<string | null>(null);
  const [turnOffCode, setTurnOffCode] = useState("");
  const enrollFeedback = useCodeEntryFeedback();
  const turnOffFeedback = useCodeEntryFeedback();

  const verified = verifiedTotpFactors(factors);
  const unverified = unverifiedTotpFactors(factors);

  const refresh = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.auth.mfa.listFactors();
    setLoading(false);
    if (error) {
      setLoadError(friendlyMfaError(error.message));
      return;
    }
    setLoadError(null);
    setFactors(((data?.all ?? []) as unknown as MfaFactorLike[]).filter((f) => f.factor_type === "totp"));
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const startSetup = async () => {
    setBusy(true);
    // Clean up any abandoned unverified factor first so a retry starts fresh.
    for (const f of unverified) {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "AugurEdu authenticator",
      issuer: "AugurEdu",
    });
    setBusy(false);
    if (error || !data) {
      toast.error(friendlyMfaError(error?.message));
      await refresh();
      return;
    }
    setPending({ factorId: data.id, qrSrc: totpQrImageSrc(data.totp.qr_code), secret: data.totp.secret });
    setEnrollCode("");
    setShowSecret(false);
  };

  const confirmSetup = async () => {
    if (!pending) return;
    if (!isValidTotpCode(enrollCode)) {
      enrollFeedback.trigger();
      toast.error("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    try {
      const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId: pending.factorId });
      if (cErr || !challenge) throw cErr ?? new Error("challenge failed");
      const { error } = await supabase.auth.mfa.verify({
        factorId: pending.factorId,
        challengeId: challenge.id,
        code: normalizeTotpCode(enrollCode),
      });
      if (error) throw error;
      toast.success("Two-factor is on for your account");
      enrollFeedback.reset();
      setPending(null);
      setEnrollCode("");
      setShowSecret(false);
      await refresh();
    } catch (e) {
      enrollFeedback.trigger();
      toast.error(friendlyMfaError(e instanceof Error ? e.message : undefined));
    } finally {
      setBusy(false);
    }
  };

  const cancelSetup = async (factorId: string) => {
    setBusy(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    setBusy(false);
    if (error) {
      toast.error(friendlyMfaError(error.message));
      return;
    }
    setPending(null);
    setEnrollCode("");
    enrollFeedback.reset();
    toast.success("Authenticator setup cancelled");
    await refresh();
  };

  const turnOff = async (factorId: string) => {
    if (!isValidTotpCode(turnOffCode)) {
      turnOffFeedback.trigger();
      toast.error("Enter the current 6-digit code to confirm turning this off.");
      return;
    }
    setBusy(true);
    try {
      // Supabase requires an aal2 session to unenroll a verified factor,
      // so prove possession of the code first, then remove the factor.
      const { error: vErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code: normalizeTotpCode(turnOffCode),
      });
      if (vErr) throw vErr;
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      toast.success("Two-factor turned off on this device's account");
      turnOffFeedback.reset();
      setTurnOffFor(null);
      setTurnOffCode("");
      await refresh();
    } catch (e) {
      turnOffFeedback.trigger();
      toast.error(friendlyMfaError(e instanceof Error ? e.message : undefined));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Checking your authenticator…
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`inline-flex items-center gap-1.5 text-sm font-medium ${
            verified.length > 0 ? "text-emerald-600 dark:text-emerald-300" : "text-amber-600 dark:text-amber-300"
          }`}
        >
          {verified.length > 0 ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
          {verified.length > 0 ? "Two-factor on" : "Two-factor off"}
        </span>
        {loadError && <span className="text-xs text-muted-foreground">{loadError}</span>}
      </div>

      <p className="text-sm text-muted-foreground leading-relaxed">
        Optional extra sign-in step: after your password (or Google sign-in), AugurEdu asks for a
        6-digit code from an authenticator app on your phone. Turn it on here if you want it —
        accounts without it keep signing in as before.
      </p>

      {verified.map((f) => (
        <div key={f.id} className="rounded-2xl border border-border/60 bg-surface/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-2 text-sm font-medium">
              <Smartphone className="h-4 w-4 text-primary" />
              {f.friendly_name || "Authenticator app"}
              <span className="text-sm font-medium text-emerald-600 dark:text-emerald-300">On</span>
            </p>
            {turnOffFor !== f.id && (
              <Button variant="outline" size="sm" className="min-h-11" onClick={() => { setTurnOffFor(f.id); setTurnOffCode(""); turnOffFeedback.reset(); }}>
                <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Turn off
              </Button>
            )}
          </div>
          {turnOffFor === f.id && (
            <div className="mt-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                Enter the current code from your authenticator app to confirm turning two-factor off.
              </p>
              <CodeEntry id={`turnoff-${f.id}`} value={turnOffCode} onChange={(v) => { setTurnOffCode(v); turnOffFeedback.clear(); }} disabled={busy} error={turnOffFeedback.error} shaking={turnOffFeedback.shaking} />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="destructive" className="min-h-11" disabled={busy} onClick={() => void turnOff(f.id)}>
                  {busy ? "Turning off…" : "Confirm turn off"}
                </Button>
                <Button size="sm" variant="outline" className="min-h-11" disabled={busy} onClick={() => setTurnOffFor(null)}>Keep it on</Button>
              </div>
            </div>
          )}
        </div>
      ))}

      {pending ? (
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-4">
          <p className="text-sm font-medium">Finish setup</p>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Scan this code with your authenticator app.</li>
            <li>Enter the 6-digit code it shows to confirm.</li>
          </ol>
          {pending.qrSrc && (
            <img src={pending.qrSrc} alt="QR code to scan with your authenticator app" className="h-44 w-44 rounded-xl bg-white p-2" />
          )}
          <div className="space-y-1.5">
            <Label htmlFor="totp-secret">Setup key (only if you can't scan)</Label>
            <div className="flex gap-2">
              <Input
                id="totp-secret"
                type={showSecret ? "text" : "password"}
                value={pending.secret}
                readOnly
                autoComplete="off"
                className="min-h-11 font-mono text-xs"
              />
              <Button type="button" variant="outline" size="sm" className="min-h-11 shrink-0" onClick={() => setShowSecret((s) => !s)}>
                {showSecret ? "Hide" : "Show"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Keep this setup key private. Anyone with it can set up codes for your account.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-code">6-digit code</Label>
            <CodeEntry id="confirm-code" value={enrollCode} onChange={(v) => { setEnrollCode(v); enrollFeedback.clear(); }} disabled={busy} error={enrollFeedback.error} shaking={enrollFeedback.shaking} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void confirmSetup()}>
              {busy ? "Confirming…" : "Confirm and turn on"}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => void cancelSetup(pending.factorId)}>
              Cancel setup
            </Button>
          </div>
        </div>
      ) : (
        !unverified.length && (
          <Button disabled={busy} onClick={() => void startSetup()}>
            {busy ? "Setting up…" : verified.length > 0 ? "Set up another authenticator" : "Set up authenticator app"}
          </Button>
        )
      )}

      {!pending && unverified.map((f) => (
        <div key={f.id} className="rounded-2xl border border-border/60 bg-surface/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              Unfinished setup <span className="text-xs text-muted-foreground">({f.friendly_name || "Authenticator app"})</span>
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="min-h-11" disabled={busy} onClick={() => void cancelSetup(f.id)}>
                Discard it
              </Button>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            This authenticator was never confirmed, so it isn't protecting your account yet. Discard it,
            or set up a fresh one above.
          </p>
        </div>
      ))}
    </div>
  );
}
