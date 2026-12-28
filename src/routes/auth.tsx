import { createFileRoute, useNavigate, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sparkles, AlertCircle, GraduationCap, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { classifyEmail, friendlyAuthError } from "@/lib/student-email";
import { normalizeEmail, passwordProblem } from "@/lib/input-guards";
import { pageMeta, canonical } from "@/lib/seo";
import { sendMagicLink, signInWithGoogle } from "@/lib/auth-helpers";
import { TurnstileWidget } from "@/components/turnstile-widget";
import {
  TURNSTILE_EXPIRED_MESSAGE,
  captchaTokenOption,
  isTurnstileEnabled,
  turnstileGate,
} from "@/lib/turnstile";
import { Mail } from "lucide-react";
import {
  clearSignupDraft,
  DISPLAY_NAME_MAX_LENGTH,
  isDisplayNameTooLong,
  readSignupDraft,
  saveSignupDraft,
  SIGNUP_DRAFT_TTL_MS,
} from "@/lib/signup-draft";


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
  const [magicSent, setMagicSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [shaking, setShaking] = useState(false);
  // Cloudflare Turnstile: disabled until VITE_TURNSTILE_SITE_KEY is set.
  // Token is single-use, so it is cleared (widget reset) after every
  // auth attempt made with it.
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);
  const [turnstileExpired, setTurnstileExpired] = useState(false);
  const turnstileEnabled = isTurnstileEnabled();
  const resetTurnstile = () => {
    setTurnstileToken("");
    setTurnstileExpired(false);
    setTurnstileResetSignal((n) => n + 1);
  };

  useEffect(() => {
    if (!loading && user) navigate({ to: "/" });
  }, [user, loading, navigate]);

  // Only sign-up keeps a same-tab, short-lived draft. It contains the name
  // and email only; the password, CAPTCHA token and auth state stay in memory.
  useEffect(() => {
    if (mode !== "signup") return;
    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* storage may be blocked */ }
    const savedAt = Date.now();
    saveSignupDraft(storage, { name, email }, savedAt);
    // Old timers are harmless: reading after the TTL removes only an expired
    // record, so a more recently edited draft is preserved.
    window.setTimeout(() => readSignupDraft(storage, savedAt + SIGNUP_DRAFT_TTL_MS), SIGNUP_DRAFT_TTL_MS);
  }, [mode, name, email]);

  const authLocation = useLocation();
  if (authLocation.pathname.startsWith("/auth/callback")) return <Outlet />;

  const emailInfo = classifyEmail(email);
  const showConsumerHint = mode === "signup" && email.includes("@") && emailInfo.kind === "consumer";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const gate = turnstileGate(turnstileToken, turnstileEnabled);
    if (!gate.ok) {
      setErrorMsg(gate.message);
      toast.error(gate.message);
      return;
    }
    if (mode === "signup" && isDisplayNameTooLong(name)) {
      const message = `Name must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`;
      setErrorMsg(message);
      toast.error(message);
      return;
    }
    if (mode === "signup") {
      const problem = passwordProblem(password);
      if (problem) {
        setErrorMsg(problem);
        toast.error(problem);
        return;
      }
    }
    const cleanEmail = normalizeEmail(email);
    const activeToken = gate.token;
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { display_name: name },
            ...captchaTokenOption(activeToken),
          },
        });
        if (error) throw error;
        let storage: Storage | null = null;
        try { storage = window.sessionStorage; } catch { /* storage may be blocked */ }
        clearSignupDraft(storage);
        setName("");
        setPassword("");
        toast.success("Account created! Check your email to confirm, then sign in."); setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
          ...(activeToken ? { options: { captchaToken: activeToken } } : {}),
        });
        if (error) throw error;
        toast.success("Welcome back!");
        navigate({ to: "/" });
      }
    } catch (err: unknown) {
      const msg = friendlyAuthError(err instanceof Error ? err.message : undefined);
      setErrorMsg(msg);
      setShaking(true);
      window.setTimeout(() => setShaking(false), 520);
      toast.error(msg);
    } finally {
      if (turnstileEnabled) resetTurnstile();
      setBusy(false);
    }
  };


  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg(null);
    // "redirecting" means the OAuth fallback is navigating the tab away,
    // so the busy state correctly stays until the page unloads. Every
    // other outcome (signed-in navigation, dismissed prompt, or an error
    // from GIS/the token exchange) must release the buttons — otherwise
    // a failed/dismissed Google prompt leaves "Please wait…" stuck.
    let redirecting = false;
    try {
      const outcome = await signInWithGoogle();
      if (outcome === "redirecting") {
        redirecting = true;
        return;
      }
      if (outcome === "signed-in") {
        toast.success("Welcome to AugurEdu!");
        navigate({ to: "/" });
      }
      // "dismissed": user closed the prompt — buttons simply re-enable.
    } catch (err: unknown) {
      const msg = friendlyAuthError(err instanceof Error ? err.message : undefined);
      toast.error(msg);
      setErrorMsg(msg);
    } finally {
      if (!redirecting) setBusy(false);
    }
  };

  const handleMagicLink = async () => {
    if (!email.includes("@")) {
      toast.error("Enter your email first");
      return;
    }
    const gate = turnstileGate(turnstileToken, turnstileEnabled);
    if (!gate.ok) {
      setErrorMsg(gate.message);
      toast.error(gate.message);
      return;
    }
    setBusy(true);
    try {
      await sendMagicLink(normalizeEmail(email), gate.token || undefined);
      setMagicSent(true);
      toast.success("Magic link sent — check your inbox.");
    } catch (err: unknown) {
      const msg = friendlyAuthError(err instanceof Error ? err.message : undefined);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      if (turnstileEnabled) resetTurnstile();
      setBusy(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-background bg-radial-aurora flex items-center justify-center px-4 sm:px-6 py-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="orb orb-brand orb-float -left-16 -top-16 h-56 w-56" />
        <div className="orb orb-accent orb-float-slow -bottom-16 -right-12 h-52 w-52" />
      </div>
      <div className="page-enter w-full max-w-md">
        <Link to="/" className="row-enter mb-8 flex items-center justify-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent glow-primary">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight">
            Augur<span className="text-gradient">.edu</span>
          </span>
        </Link>

        <div className={`pop-card glass relative rounded-3xl p-8${shaking ? " augur-shake" : ""}`}>
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "signin"
              ? "Sign in to save and track your predictions."
              : "Start forecasting your academic future."}
          </p>

          <div className="row-enter mt-6" style={{ animationDelay: "100ms" }}>
            <Button
              type="button"
              variant="outline"
              className="pop-btn h-11 w-full"
              onClick={handleGoogle}
              disabled={busy}
            >
              Continue with Google
            </Button>
          </div>

          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
            <div className="h-px flex-1 bg-border" />
            or
            <div className="h-px flex-1 bg-border" />
          </div>

          <form key={mode} onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div className="row-enter space-y-1.5" style={{ animationDelay: "140ms" }}>
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  autoComplete="name"
                  className="h-11"
                  value={name}
                  maxLength={DISPLAY_NAME_MAX_LENGTH}
                  onChange={(e) => setName(e.target.value.slice(0, DISPLAY_NAME_MAX_LENGTH))}
                  placeholder="Ada Lovelace"
                  aria-describedby="signup-name-limit"
                />
                <p id="signup-name-limit" className="text-xs text-muted-foreground">Maximum {DISPLAY_NAME_MAX_LENGTH} characters.</p>
              </div>
            )}
            <div className="row-enter space-y-1.5" style={{ animationDelay: "180ms" }}>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                className="h-11"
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
            <div className="row-enter space-y-1.5" style={{ animationDelay: "220ms" }}>
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  className="h-11 pr-12"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
            <TurnstileWidget
              onTokenChange={(token) => {
                setTurnstileToken(token);
                if (token) setTurnstileExpired(false);
              }}
              onExpire={() => setTurnstileExpired(true)}
              resetSignal={turnstileResetSignal}
            />
            {turnstileExpired && turnstileEnabled && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{TURNSTILE_EXPIRED_MESSAGE}</span>
              </div>
            )}
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
            <div className="row-enter" style={{ animationDelay: "260ms" }}>
              <Button type="submit" className="pop-cta h-11 w-full" disabled={busy}>
                {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
              </Button>
            </div>
            {mode === "signup" && (
              <p className="text-xs text-muted-foreground">
                By creating an account, you agree to our{" "}
                <Link to="/privacy" className="underline underline-offset-4 hover:text-foreground">Privacy Policy</Link>{" "}
                and{" "}
                <Link to="/terms" className="underline underline-offset-4 hover:text-foreground">Terms of Use</Link>.
              </p>
            )}

          </form>

          {!magicSent && (
            <div className="mt-4 text-center">
              <button type="button" onClick={handleMagicLink} disabled={busy} className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
                Email me a magic sign-in link instead
              </button>
            </div>
          )}
          {magicSent && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>Magic link sent to <strong>{email}</strong> — tap it in your inbox to sign in.</span>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signin" ? "New here? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setShowPassword(false);
                setPassword("");
                setTurnstileToken("");
                setTurnstileExpired(false);
                setTurnstileResetSignal((n) => n + 1);
                if (mode === "signup") {
                  let storage: Storage | null = null;
                  try { storage = window.sessionStorage; } catch { /* storage may be blocked */ }
                  clearSignupDraft(storage);
                  setName("");
                  setEmail("");
                  setMode("signin");
                } else {
                  let draft = null;
                  try { draft = readSignupDraft(window.sessionStorage); } catch { /* storage may be blocked */ }
                  setName(draft?.name ?? "");
                  setEmail(draft?.email ?? "");
                  setMode("signup");
                }
              }}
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
