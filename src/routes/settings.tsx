import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { Suspense, lazy, useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import { useReplyStyle } from "@/hooks/use-reply-style";
import { REPLY_STYLES, type ReplyStyle } from "@/lib/reply-style";
import { Input } from "@/components/ui/input";
import { DISPLAY_NAME_MAX_LENGTH, isDisplayNameTooLong } from "@/lib/signup-draft";
import { BIO_MAX_LENGTH, isBioTooLong, passwordProblem } from "@/lib/input-guards";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { KeyRound, LogOut, Mail, ShieldCheck, ArrowLeft, Users, BellRing, CalendarClock, Play, Database, UserRound, Palette, MessageSquareText, Scale, LifeBuoy, Cookie, Trash2 } from "lucide-react";
import { SETTINGS_SECTIONS, settingsSectionHref } from "@/lib/settings-sections";
import { deleteMyAccount } from "@/lib/account-deletion.functions";
import { isDeletionConfirmed } from "@/lib/account-deletion";

// Below-the-fold sections load as their own chunks, so the first settings
// paint does not wait on the study catalogue, OTP inputs or push helpers.
const StudyProfileForm = lazy(() =>
  import("@/components/study-profile-form").then((m) => ({ default: m.StudyProfileForm })),
);
const ReminderSettings = lazy(() =>
  import("@/components/reminder-settings").then((m) => ({ default: m.ReminderSettings })),
);
const PushSettings = lazy(() =>
  import("@/components/push-settings").then((m) => ({ default: m.PushSettings })),
);
const TwoFactorSettings = lazy(() =>
  import("@/components/two-factor-settings").then((m) => ({ default: m.TwoFactorSettings })),
);

function SectionLoading() {
  return (
    <p className="flex min-h-11 items-center text-sm text-muted-foreground" aria-busy="true">
      Loading…
    </p>
  );
}

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Account settings — Augur.edu" },
      { name: "description", content: "Update your profile, security, two-factor sign-in, notifications and preferences." },
    ],
  }),
  component: SettingsPage,
});

const PROFILE_LEVELS = ["Prospective (JAMB)", "100L", "200L", "300L", "400L", "500L", "600L", "Graduate"];
const SUPPORT_EMAIL = "ayindeadebola9@gmail.com";

function SettingsPage() {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [replyStyle, setReplyStyle] = useReplyStyle();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Profile basics (profiles table row) — same fields and save path as /profile.
  const [profileForm, setProfileForm] = useState({ display_name: "", username: "", level: "", bio: "" });
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [usernameError, setUsernameError] = useState("");

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (!alive) return;
      const p = data as any;
      setProfileForm({
        display_name: p?.display_name ?? user.user_metadata?.display_name ?? "",
        username: p?.username ?? "",
        level: p?.level ?? "",
        bio: p?.bio ?? "",
      });
      setProfileLoading(false);
    })();
    return () => { alive = false; };
  }, [user]);

  const saveProfileBasics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (isDisplayNameTooLong(profileForm.display_name)) {
      toast.error(`Display name must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`);
      return;
    }
    const username = profileForm.username.trim().replace(/^@/, "").toLowerCase();
    setUsernameError("");
    if (!/^[a-z0-9][a-z0-9_]{2,23}$/.test(username)) {
      setUsernameError("Use 3–24 lowercase letters, numbers or underscores.");
      toast.error("That username is not valid.");
      return;
    }
    if (isBioTooLong(profileForm.bio)) {
      toast.error(`Bio must be ${BIO_MAX_LENGTH} characters or fewer — shorten it and save again.`);
      return;
    }
    const { data: existing } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", username)
      .neq("id", user.id)
      .maybeSingle();
    if (existing) {
      setUsernameError("That username is already taken.");
      toast.error("That username is already taken.");
      return;
    }
    setProfileSaving(true);
    const payload = {
      id: user.id,
      display_name: profileForm.display_name.trim() || null,
      username,
      level: profileForm.level || null,
      bio: profileForm.bio.trim() || null,
    };
    // Update-then-insert, exactly like the profile page save.
    let error: any = null;
    const { data: updatedRows, error: updateErr } = await supabase
      .from("profiles")
      .update({ display_name: payload.display_name, username: payload.username, level: payload.level, bio: payload.bio })
      .eq("id", user.id)
      .select("id");
    if (updateErr) {
      error = updateErr;
    } else if (!updatedRows || updatedRows.length === 0) {
      const { error: insertErr } = await supabase.from("profiles").insert(payload);
      error = insertErr;
    }
    setProfileSaving(false);
    if (error) {
      const msg = error.code === "23505" ? "That username is already taken." : error.message;
      setUsernameError(msg);
      toast.error(msg);
      return;
    }
    setProfileForm((f) => ({ ...f, username }));
    toast.success("Profile saved");
  };

  const updatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(pw);
    if (problem) {
      toast.error(problem);
      return;
    }
    if (pw !== pw2) {
      toast.error("Passwords do not match");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Password updated");
      setPw("");
      setPw2("");
    }
  };

  const doSignOut = async () => {
    await signOut();
    navigate({ to: "/" });
  };

  const deleteAccount = async () => {
    if (deletingAccount || !isDeletionConfirmed(deleteText)) return;
    setDeletingAccount(true);
    try {
      await deleteMyAccount({ data: { confirmation: deleteText } });
      try { await signOut(); } catch {}
      toast.success("Your account and your AugurEdu data are deleted.");
      navigate({ to: "/auth" });
    } catch (err: any) {
      toast.error(err?.message || "Could not delete your account. Please try again, or email support from your account email.");
      setDeletingAccount(false);
    }
  };

  const replayTutorial = () => {
    try { localStorage.removeItem("auguredu_first_login_tutorial_v1"); } catch {}
    try { window.dispatchEvent(new Event("auguredu:replay-tutorial")); } catch {}
    toast.success("Tour will show on the home page");
    navigate({ to: "/home-preview" });
  };

  const showCookieNoticeAgain = () => {
    try { localStorage.removeItem("auguredu_cookie_notice_acknowledged"); } catch {}
    try { window.dispatchEvent(new Event("auguredu:show-cookie-notice")); } catch {}
    toast.success("Cookie notice shown again");
  };

  const signInProviders = Array.from(
    new Set(
      [
        user?.app_metadata?.provider,
        ...(((user as any)?.identities ?? []) as any[]).map((i) => i.provider),
      ].filter(Boolean) as string[],
    ),
  );
  const signInMethodLabel = signInProviders.length
    ? signInProviders.map((p) => (p === "email" ? "Email & password" : p === "google" ? "Google" : p)).join(" + ")
    : "—";

  return (
    <div className="bg-grid min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-12 pb-20">
        <Link
          to="/profile"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to profile
        </Link>
        <header className="mt-6">
          <h1 className="font-display text-3xl font-semibold">Account settings</h1>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Profile, security, study details, notifications and preferences.
          </p>
        </header>

        <nav aria-label="Settings sections" className="mt-6 flex flex-wrap gap-x-2 gap-y-1">
          {SETTINGS_SECTIONS.map((section) => (
            <a
              key={section.id}
              href={settingsSectionHref(section.id)}
              className="inline-flex min-h-11 items-center px-2 py-2 text-sm font-medium text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:underline"
            >
              {section.label}
            </a>
          ))}
        </nav>

        <div className="mt-8 grid gap-6">
          <section id="account" className="glass scroll-mt-28 rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Mail className="h-4 w-4 text-primary" /> Account
            </h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border/40 pb-2">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="min-w-0 font-medium break-all">{user?.email}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border/40 pb-2">
                <dt className="text-muted-foreground">Sign-in method</dt>
                <dd className="min-w-0 font-medium break-all">{signInMethodLabel}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border/40 pb-2">
                <dt className="text-muted-foreground">User ID</dt>
                <dd className="font-mono text-xs">{user?.id.slice(0, 12)}…</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <dt className="text-muted-foreground">Status</dt>
                <dd className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" /> Active
                </dd>
              </div>
            </dl>
          </section>

          <section id="profile-basics" className="glass scroll-mt-28 rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <UserRound className="h-4 w-4 text-primary" /> Profile basics
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              The name, username, level and bio people see on your profile. School, department and
              study details are saved just below.
            </p>
            <form onSubmit={saveProfileBasics} className="mt-5 grid gap-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="display-name">Display name</Label>
                  <Input
                    className="h-11"
                    id="display-name"
                    value={profileForm.display_name}
                    maxLength={DISPLAY_NAME_MAX_LENGTH}
                    onChange={(e) => setProfileForm({ ...profileForm, display_name: e.target.value.slice(0, DISPLAY_NAME_MAX_LENGTH) })}
                    placeholder="Your name"
                    disabled={profileLoading}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    className="h-11"
                    id="username"
                    aria-invalid={usernameError ? true : undefined}
                    aria-describedby={usernameError ? "username-error" : undefined}
                    value={profileForm.username}
                    onChange={(e) => { setProfileForm({ ...profileForm, username: e.target.value }); if (usernameError) setUsernameError(""); }}
                    onBlur={(e) => { const u = e.target.value.trim().replace(/^@/, "").toLowerCase(); if (u && !/^[a-z0-9][a-z0-9_]{2,23}$/.test(u)) setUsernameError("Use 3–24 lowercase letters, numbers or underscores."); }}
                    placeholder="username"
                    disabled={profileLoading}
                  />
                  {usernameError && <p id="username-error" role="alert" className="text-xs text-destructive">{usernameError}</p>}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-level">Level shown on your profile</Label>
                <select
                  id="profile-level"
                  value={profileForm.level}
                  onChange={(e) => setProfileForm({ ...profileForm, level: e.target.value })}
                  disabled={profileLoading}
                  className="min-h-11 w-full rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Choose your level</option>
                  {PROFILE_LEVELS.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bio">Bio</Label>
                <textarea
                  id="bio"
                  value={profileForm.bio}
                  maxLength={BIO_MAX_LENGTH}
                  onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value.slice(0, BIO_MAX_LENGTH) })}
                  placeholder="A line about you and what you're studying"
                  rows={3}
                  disabled={profileLoading}
                  aria-describedby="bio-limit"
                  className="min-h-11 w-full rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                />
                <p id="bio-limit" className="text-xs text-muted-foreground">{profileForm.bio.length}/{BIO_MAX_LENGTH} characters</p>
              </div>
              <div>
                <Button type="submit" className="min-h-11" disabled={profileSaving || profileLoading}>
                  {profileSaving ? "Saving…" : "Save profile"}
                </Button>
              </div>
            </form>
          </section>

          <section id="security" className="glass scroll-mt-28 rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <ShieldCheck className="h-4 w-4 text-primary" /> Security &amp; two-factor sign-in
            </h2>
            <div className="mt-5">
              <Suspense fallback={<SectionLoading />}>
                <TwoFactorSettings />
              </Suspense>
            </div>
            <div className="mt-8 border-t border-border/40 pt-6">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold">
                <KeyRound className="h-4 w-4 text-primary" /> Change password
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Use at least 6 characters. You'll stay signed in on this device. Accounts that only
                sign in with Google don't have an AugurEdu password to change here.
              </p>
              <form onSubmit={updatePassword} className="mt-5 grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pw">New password</Label>
                  <Input
                    className="h-11"
                    id="pw"
                    type="password"
                    value={pw}
                    onChange={(e) => setPw(e.target.value)}
                    placeholder="••••••••"
                    minLength={6}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pw2">Confirm password</Label>
                  <Input
                    className="h-11"
                    id="pw2"
                    type="password"
                    value={pw2}
                    onChange={(e) => setPw2(e.target.value)}
                    placeholder="••••••••"
                    minLength={6}
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <Button type="submit" className="min-h-11" disabled={busy}>
                    {busy ? "Updating…" : "Update password"}
                  </Button>
                </div>
              </form>
            </div>
          </section>

          <section id="study-profile" className="glass scroll-mt-28 rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Users className="h-4 w-4 text-primary" /> Study profile
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Your school, department, level and study details. Campus matching, groups and chats use these.
            </p>
            <div className="mt-5">
              <Suspense fallback={<SectionLoading />}>
                <StudyProfileForm />
              </Suspense>
            </div>
          </section>

          <section id="preferences" className="glass scroll-mt-28 rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Palette className="h-4 w-4 text-primary" /> Preferences &amp; notifications
            </h2>

            <div className="mt-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Appearance</p>
                  <p className="text-xs text-muted-foreground">Light or dark theme on this device.</p>
                </div>
                <div className="flex rounded-full border border-border p-1" role="group" aria-label="Appearance">
                  {(["light", "dark"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTheme(t)}
                      aria-pressed={theme === t}
                      className={`inline-flex min-h-11 items-center rounded-full px-5 py-2.5 text-sm font-medium capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        theme === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/40 pt-5">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-sm font-medium">
                    <MessageSquareText className="h-4 w-4 text-primary" /> How Augur replies
                  </p>
                  <p className="text-xs text-muted-foreground">Used in Augur chat on this device.</p>
                </div>
                <select
                  value={replyStyle}
                  onChange={(e) => setReplyStyle(e.target.value as ReplyStyle)}
                  aria-label="How Augur replies"
                  className="min-h-11 rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {(Object.keys(REPLY_STYLES) as ReplyStyle[]).map((k) => (
                    <option key={k} value={k}>{REPLY_STYLES[k].label}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/40 pt-5">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-sm font-medium">
                    <Cookie className="h-4 w-4 text-primary" /> Cookie notice
                  </p>
                  <p className="text-xs text-muted-foreground">Show the short cookie notice again.</p>
                </div>
                <Button variant="outline" size="sm" className="min-h-11" onClick={showCookieNoticeAgain}>
                  Show again
                </Button>
              </div>
            </div>

            <div className="mt-8 border-t border-border/40 pt-6">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold">
                <BellRing className="h-4 w-4 text-primary" /> Push notifications
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Phone notifications — arrive even when Augur is closed.
              </p>
              <div className="mt-5">
                <Suspense fallback={<SectionLoading />}>
                  <PushSettings />
                </Suspense>
              </div>
            </div>

            <div className="mt-8 border-t border-border/40 pt-6">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold">
                <CalendarClock className="h-4 w-4 text-primary" /> Study &amp; prediction reminders
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                In-app reminders — shown while Augur is open.
              </p>
              <div className="mt-5">
                <Suspense fallback={<SectionLoading />}>
                  <ReminderSettings />
                </Suspense>
              </div>
            </div>
          </section>

          <section id="privacy-help" className="glass scroll-mt-28 rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Scale className="h-4 w-4 text-primary" /> Privacy, policies &amp; help
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              How AugurEdu handles your data, payments and cookies — and how to reach support.
            </p>
            <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <Link to="/privacy" className="inline-flex min-h-11 items-center rounded-2xl border border-border/60 bg-surface/40 px-4 py-3 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Privacy policy
              </Link>
              <Link to="/terms" className="inline-flex min-h-11 items-center rounded-2xl border border-border/60 bg-surface/40 px-4 py-3 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Terms of use
              </Link>
              <Link to="/refund-policy" className="inline-flex min-h-11 items-center rounded-2xl border border-border/60 bg-surface/40 px-4 py-3 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Refund policy
              </Link>
              <Link to="/cookie-policy" className="inline-flex min-h-11 items-center rounded-2xl border border-border/60 bg-surface/40 px-4 py-3 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Cookie policy
              </Link>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex min-h-11 items-center rounded-2xl border border-border/60 bg-surface/40 px-4 py-3 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Email support: {SUPPORT_EMAIL}
              </a>
              <Link to="/help" className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-border/60 bg-surface/40 px-4 py-3 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <LifeBuoy className="h-4 w-4 text-primary" /> Help &amp; contact
              </Link>
            </div>
          </section>

          <section id="help-tour" className="glass scroll-mt-28 rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Play className="h-4 w-4 text-primary" /> Help tour
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Show the first-login tour again — Predictor, Course notes, Exams &amp; Quiz, Campus and Homework.
            </p>
            <Button variant="outline" className="mt-4 min-h-11" onClick={replayTutorial}>
              <Play className="mr-2 h-3.5 w-3.5" /> Show tour again
            </Button>
          </section>

          <section id="your-data" className="glass scroll-mt-28 rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Database className="h-4 w-4 text-primary" /> Your data
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Delete saved predictions from your{" "}
              <Link to="/profile" className="underline underline-offset-4 hover:text-foreground">profile</Link>.
              To delete your account and its data yourself, use the permanent delete box just below.
              If anything goes wrong there, email support from your account email — see{" "}
              <Link to="/help" className="underline underline-offset-4 hover:text-foreground">Help &amp; contact</Link>.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button variant="outline" className="min-h-11" asChild>
                <Link to="/profile">Open profile</Link>
              </Button>
              <Button variant="outline" className="min-h-11" asChild>
                <Link to="/help">Help &amp; contact</Link>
              </Button>
            </div>
            <div className="mt-6 rounded-2xl border border-destructive/40 bg-destructive/5 p-4">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold text-destructive">
                <Trash2 className="h-4 w-4" /> Delete account permanently
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                This removes your sign-in and your AugurEdu data — profile, predictions, chats,
                notes you sell, wallet, points and files you uploaded. This cannot be undone.
                To confirm, type <strong>DELETE</strong> below, then tap the red button.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Input
                  id="delete-confirm"
                  aria-label="Type DELETE to confirm account deletion"
                  value={deleteText}
                  onChange={(e) => setDeleteText(e.target.value)}
                  placeholder="Type DELETE"
                  autoComplete="off"
                  className="h-11 sm:max-w-56"
                  disabled={deletingAccount}
                />
                <Button
                  type="button"
                  variant="destructive"
                  className="min-h-11"
                  disabled={!isDeletionConfirmed(deleteText) || deletingAccount}
                  onClick={deleteAccount}
                >
                  {deletingAccount ? "Deleting…" : "Delete my account"}
                </Button>
              </div>
            </div>
          </section>

          <section id="session" className="glass scroll-mt-28 rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <LogOut className="h-4 w-4 text-accent" /> Session
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Sign out on this device. You'll need to sign in again to access your profile.
            </p>
            <Button variant="outline" className="mt-4 min-h-11" onClick={doSignOut}>
              <LogOut className="mr-2 h-3.5 w-3.5" /> Sign out
            </Button>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
