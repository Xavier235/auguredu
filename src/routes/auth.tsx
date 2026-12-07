import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sparkles, AlertCircle, GraduationCap, Phone, Mail, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { classifyEmail, friendlyAuthError } from "@/lib/student-email";
import { pageMeta, canonical } from "@/lib/seo";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: pageMeta({
      title: "Sign in · Augur.edu",
      description: "Sign in or create your Augur.edu account to save predictions and personalize your study tools.",
      path: "/auth",
    }),
    links: canonical("/auth"),
  }),
  component: AuthPage,
});

/** Normalize Nigerian / international phone input to E.164 (+234...). */
function normalizePhone(raw: string): string {
  const digits = raw.trim().replace(/[\s()-]/g, "");
  if (digits.startsWith("+")) return digits;
  if (digits.startsWith("234")) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `+234${digits.slice(1)}`;
  if (digits.length === 10) return `+234${digits}`;
  return digits;
}

function isValidPhone(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone);
}

function AuthPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [method, setMethod] = useState<"email" | "phone">("email");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate({ to: "/" });
  }, [user, loading, navigate]);

  const emailInfo = classifyEmail(email);
  const showConsumerHint = method === "email" && mode === "signup" && email.includes("@") && emailInfo.kind === "consumer";

  const fail = (err: unknown) => {
    const msg = friendlyAuthError(err instanceof Error ? err.message : undefined);
    setErrorMsg(msg);
    toast.error(msg);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/`,
            data: { display_name: name },
          },
        });
        if (error) throw error;
        toast.success("Account created! Check your email to confirm, then sign in.");
        setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Welcome back!");
        navigate({ to: "/" });
      }
    } catch (err: unknown) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  // Fixed: use Supabase native Google OAuth (works on Vercel + Lovable).
  // Previously used Lovable broker route /~oauth/initiate which 404s on Vercel.
  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/`,
        },
      });
      if (error) throw error;
      // On success Supabase redirects to Google; nothing more to do here.
    } catch (err: unknown) {
      fail(err);
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const normalized = normalizePhone(phone);
    if (!isValidPhone(normalized)) {
      const msg = "Enter a valid phone number, e.g. 0803 123 4567 or +2348031234567.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone: normalized,
        options: { shouldCreateUser: true },
      });
      if (error) throw error;
      setPhone(normalized);
      setOtpSent(true);
      toast.success(`Code sent to ${normalized}`);
    } catch (err: unknown) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (otp.trim().length !== 6) {
      const msg = "Enter the 6-digit code from your SMS.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        phone,
        token: otp.trim(),
        type: "sms",
      });
      if (error) throw error;
      if (!data.session) throw new Error("Verification did not create a session. Try again.");
      toast.success("Welcome!");
      navigate({ to: "/" });
    } catch (err: unknown) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-background bg-radial-aurora flex items-center justify-center px-6 py-20">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-8 flex items-center justify-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent glow-primary">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight">
            Augur<span className="text-gradient">.edu</span>
          </span>
        </Link>

        <div className="glass rounded-3xl p-8">
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "signin"
              ? "Sign in to save and track your predictions."
              : "Start forecasting your academic future."}
          </p>

          <Button
            type="button"
            variant="outline"
            className="mt-6 w-full"
            onClick={handleGoogle}
            disabled={busy}
          >
            Continue with Google
          </Button>

          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
            <div className="h-px flex-1 bg-border" />
            or
            <div className="h-px flex-1 bg-border" />
          </div>

          <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border bg-muted/40 p-1">
            <Button
              type="button"
              variant={method === "email" ? "default" : "ghost"}
              size="sm"
              onClick={() => { setMethod("email"); setErrorMsg(null); setOtpSent(false); }}
              className="gap-1.5"
            >
              <Mail className="h-3.5 w-3.5" /> Email
            </Button>
            <Button
              type="button"
              variant={method === "phone" ? "default" : "ghost"}
              size="sm"
              onClick={() => { setMethod("phone"); setErrorMsg(null); setOtpSent(false); }}
              className="gap-1.5"
            >
              <Phone className="h-3.5 w-3.5" /> Phone
            </Button>
          </div>

          {method === "email" ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@school.edu"
                />
              </div>
              {showConsumerHint && (
                <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-xs text-foreground">
                  <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>
                    We recommend using your school email (ending in <code>.edu</code>, <code>.edu.ng</code> or <code>.ac.ng</code>) so we can verify you as a student.
                  </span>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
              </Button>
            </form>
          ) : (
            <>
              {!otpSent ? (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone number</Label>
                    <Input
                      id="phone"
                      type="tel"
                      inputMode="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0803 123 4567 or +2348031234567"
                    />
                    <p className="text-xs text-muted-foreground">
                      We&apos;ll text you a 6-digit code. Nigerian numbers (080… / +234…) work automatically.
                    </p>
                  </div>
                  {errorMsg && (
                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy ? "Sending…" : "Send code via SMS"}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>6-digit code sent to {phone}</Label>
                    <InputOTP maxLength={6} value={otp} onChange={setOtp} autoFocus>
                      <InputOTPGroup>
                        {[0, 1, 2, 3, 4, 5].map((i) => (
                          <InputOTPSlot key={i} index={i} />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                  {errorMsg && (
                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy ? "Verifying…" : "Verify & sign in"}
                  </Button>
                  <button
                    type="button"
                    onClick={() => { setOtpSent(false); setOtp(""); setErrorMsg(null); }}
                    className="w-full text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
                  >
                    Use a different number
                  </button>
                </form>
              )}
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                Phone login needs Supabase &rarr; Authentication &rarr; Providers &rarr; Phone enabled (Twilio/Vonage).
              </p>
            </>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signin" ? "New here? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {mode === "signin" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </main>
  );
}
