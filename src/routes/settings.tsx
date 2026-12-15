import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { KeyRound, LogOut, Mail, ShieldCheck, ArrowLeft, Users, BellRing, Play, Trash2 } from "lucide-react";
import { StudyProfileForm } from "@/components/study-profile-form";
import { PageHero } from "@/components/page-hero";
import { ReminderSettings } from "@/components/reminder-settings";
import { PushSettings } from "@/components/push-settings";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Account settings — Augur.edu" },
      { name: "description", content: "Update your password, manage your account and sign out." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [loading, user, navigate]);

  const updatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 6) {
      toast.error("Password must be at least 6 characters");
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

  const replayTutorial = () => {
    try { localStorage.removeItem("auguredu_first_login_tutorial_v1"); } catch {}
    try { window.dispatchEvent(new Event("auguredu:replay-tutorial")); } catch {}
    toast.success("Tour will show on the home page");
    navigate({ to: "/home-preview" });
  };

  return (
    <div className="bg-grid min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-12 pb-20">
        <Link
          to="/profile"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to profile
        </Link>
        <div className="mt-6">
          <PageHero
            align="left"
            eyebrow="Your account"
            title={<>Account <span className="text-gradient">settings</span></>}
            lede={<>Manage your login, password and session.</>}
          />
        </div>

        <div className="mt-8 grid gap-6">
          <section className="glass rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Mail className="h-4 w-4 text-primary" /> Account
            </h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between border-b border-border/40 pb-2">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-medium">{user?.email}</dd>
              </div>
              <div className="flex items-center justify-between border-b border-border/40 pb-2">
                <dt className="text-muted-foreground">User ID</dt>
                <dd className="font-mono text-xs">{user?.id.slice(0, 12)}…</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">Status</dt>
                <dd className="inline-flex items-center gap-1.5 text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" /> Active
                </dd>
              </div>
            </dl>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Users className="h-4 w-4 text-primary" /> Study profile
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Your school, department, level and study details. Campus matching, groups and chats use these.
            </p>
            <div className="mt-5">
              <StudyProfileForm />
            </div>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <KeyRound className="h-4 w-4 text-primary" /> Change password
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Use at least 6 characters. You'll stay signed in on this device.
            </p>
            <form onSubmit={updatePassword} className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pw">New password</Label>
                <Input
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
                <Button type="submit" disabled={busy}>
                  {busy ? "Updating…" : "Update password"}
                </Button>
              </div>
            </form>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <BellRing className="h-4 w-4 text-primary" /> Push notifications
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Real Web Push — arrives even when Augur is closed.
            </p>
            <div className="mt-5">
              <PushSettings />
            </div>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <BellRing className="h-4 w-4 text-primary" /> Study & prediction reminders
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Daily quiz + timetable + prediction reminders in this app.
            </p>
            <div className="mt-5">
              <ReminderSettings />
            </div>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Play className="h-4 w-4 text-primary" /> Help tour
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Show the first-login tour again — Predictor, Course notes, Exams & Quiz, Campus and Homework.
            </p>
            <Button variant="outline" className="mt-4" onClick={replayTutorial}>
              <Play className="mr-2 h-3.5 w-3.5" /> Show tour again
            </Button>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Trash2 className="h-4 w-4 text-primary" /> Your data
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Delete saved predictions anytime from your{" "}
              <Link to="/profile" className="underline underline-offset-4 hover:text-foreground">profile</Link>.
              To request deletion of your account and associated data, email support from your account email — see{" "}
              <Link to="/help" className="underline underline-offset-4 hover:text-foreground">Help &amp; contact</Link>.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button variant="outline" asChild>
                <Link to="/profile">Open profile</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/help">Help &amp; contact</Link>
              </Button>
            </div>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <LogOut className="h-4 w-4 text-accent" /> Session
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Sign out on this device. You'll need to sign in again to access your profile.
            </p>
            <Button variant="outline" className="mt-4" onClick={doSignOut}>
              <LogOut className="mr-2 h-3.5 w-3.5" /> Sign out
            </Button>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
