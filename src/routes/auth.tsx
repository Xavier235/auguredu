import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sparkles, AlertCircle, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { classifyEmail, friendlyAuthError } from "@/lib/student-email";
import { pageMeta, canonical } from "@/lib/seo";
import { sendPhoneOtp, verifyPhoneOtp, sendMagicLink, signInWithGoogleDirect } from "@/lib/phone-auth";
import { MessageCircle, Mail, KeyRound, Loader2 } from "lucide-react";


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

function AuthPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [tab, setTab] = useState<"email" | "phone">("email");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [magicSent, setMagicSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) navigate({ to: "/" });
  }, [user, loading, navigate]);

  const emailInfo = classifyEmail(email);
  const showConsumerHint = mode === "signup" && email.includes("@") && emailInfo.kind === "consumer";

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
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { display_name: name },
          },
        });
        if (error) throw error;
        toast.success("Account created! Check your email to confirm, then sign in."); setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Welcome back!");
        navigate({ to: "/" });
      }
    } catch (err: unknown) {
      const msg = friendlyAuthError(err instanceof Error ? err.message : undefined);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };


  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await signInWithGoogleDirect();
    } catch (err: unknown) {
      const msg = friendlyAuthError(err instanceof Error ? err.message : undefined);
      try {
        const result = await lovable.auth.signInWithOAuth("google", {
          redirect_uri: window.location.origin,
        });
        if (result.error) {
          toast.error(msg || result.error.message || "Google sign-in failed");
          setErrorMsg(msg || result.error.message || "Google sign-in failed");
          setBusy(false);
          return;
        }
        if (result.redirected) return;
        navigate({ to: "/" });
      } catch {
        toast.error(msg);
        setErrorMsg(msg);
        setBusy(false);
      }
    }
  };

  const handleSendOtp = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const to = await sendPhoneOtp(phone);
      setSentTo(to);
      setOtpSent(true);
      toast.success("Code sent! Check your SMS.");
    } catch (err: unknown) {
      const msg = friendlyAuthError(err instanceof Error ? err.message : undefined);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await verifyPhoneOtp(sentTo, otp);
      toast.success("Welcome to Augur.edu!");
      navigate({ to: "/" });
    } catch (err: unknown) {
      const msg = friendlyAuthError(err instanceof Error ? err.message : undefined);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleMagicLink = async () => {
    if (!email.includes("@")) {
      toast.error("Enter your email first");
      return;
    }
    setBusy(true);
    try {
      await sendMagicLink(email);
      setMagicSent(true);
      toast.success("Magic link sent — check your inbox.");
    } catch (err: unknown) {
      const msg = friendlyAuthError(err instanceof Error ? err.message : undefined);
      setErrorMsg(msg);
      toast.error(msg);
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

          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/40 p-1" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "email"} onClick={() => setTab("email")} className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${tab === "email" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              <Mail className="h-4 w-4" /> Email / Google
            </button>
            <button type="button" role="tab" aria-selected={tab === "phone"} onClick={() => setTab("phone")} className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${tab === "phone" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              <MessageCircle className="h-4 w-4" /> Phone OTP
            </button>
          </div>

          {tab === "phone" ? (
            <div className="space-y-4">
              {!otpSent ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone number</Label>
                    <Input id="phone" type="tel" inputMode="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0906 111 2222" autoComplete="tel" />
                    <p className="text-xs text-muted-foreground">Nigerian numbers only — we'll text you a 6-digit code.</p>
                  </div>
                  {errorMsg && (
                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                  <Button type="button" className="w-full" disabled={busy} onClick={handleSendOtp}>
                    {busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending…</> : <>Send code via SMS</>}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">Prefer email? <button type="button" className="underline underline-offset-4 hover:text-foreground" onClick={() => setTab("email")}>Switch to Email / Google</button></p>
                </>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
                    <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>We sent a code to <strong>{sentTo}</strong>. Enter it below.</span>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="otp">Verification code</Label>
                    <Input id="otp" type="text" inputMode="numeric" required maxLength={8} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="123456" autoComplete="one-time-code" className="tracking-[0.3em] text-center text-lg" />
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
                  <button type="button" className="w-full text-center text-xs text-muted-foreground hover:text-foreground" onClick={() => { setOtpSent(false); setOtp(""); setErrorMsg(null); }}>
                    Wrong number? Use a different number
                  </button>
                </form>
              )}
            </div>
          ) : (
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
          )}

          {tab === "email" && !magicSent && (
            <div className="mt-4 text-center">
              <button type="button" onClick={handleMagicLink} disabled={busy} className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
                Email me a magic sign-in link instead
              </button>
            </div>
          )}
          {tab === "email" && magicSent && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>Magic link sent to <strong>{email}</strong> — tap it in your inbox to sign in.</span>
            </div>
          )}

          {tab === "email" && (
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
          )}
        </div>
      </div>
    </main>
  );
}
