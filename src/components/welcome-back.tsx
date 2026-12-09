import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { tierLabel } from "@/lib/payments-config";
import { isCreatorEmail } from "@/lib/roles";
import { resolveAvatarUrl } from "@/lib/avatar";
import {
  TrendingUp,
  GraduationCap,
  Crown,
  History,
  CalendarDays,
  Clock3,
  Copy,
  Check,
  ArrowRight,
} from "lucide-react";

type StudyFields = {
  school: string | null;
  department: string | null;
  level: string | null;
};

export function WelcomeBack() {
  const { user } = useAuth();
  const [tier, setTier] = useState("free");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState<string | null>(null);
  const [avatarRaw, setAvatarRaw] = useState<string | null>(null);
  const [avatarSrc, setAvatarSrc] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [school, setSchool] = useState<string | null>(null);
  const [level, setLevel] = useState<string | null>(null);
  const [department, setDepartment] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(new Date());

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);

  useEffect(() => {
    if (!user) return;
    const metaName = (user.user_metadata as any)?.full_name || (user.user_metadata as any)?.name || "";
    const emailName = (user.email || "").split("@")[0]?.replace(/[._-]+/g, " ").trim();
    setDisplayName(String(metaName || emailName || "Student").split(/\s+/)[0]);
    (async () => {
      try {
        const fetchProf = Promise.all([
          supabase.from("profiles").select("display_name, subscription_tier, username, avatar_url, school, level").eq("id", user.id).maybeSingle(),
          (supabase as any).from("study_profiles").select("school, department, level").eq("user_id", user.id).maybeSingle(),
        ]);
        const [{ data: prof }, { data: study }] = await Promise.race([fetchProf, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 6000))]);
        const p: any = prof;
        const s: StudyFields | null = (study as any) ?? null;
        if (p?.display_name) setDisplayName(String(p.display_name).split(/\s+/)[0]);
        setTier(p?.subscription_tier ?? "free");
        setUsername(p?.username?.trim() || null);
        setAvatarRaw(p?.avatar_url || null);
        setSchool(p?.school?.trim() || s?.school?.trim() || null);
        setLevel(p?.level?.trim() || s?.level?.trim() || null);
        setDepartment(s?.department?.trim() || null);
      } catch { /* keep defaults */ }
    })();
  }, [user?.id]);

  useEffect(() => {
    let alive = true;
    setAvatarError(false);
    if (!avatarRaw) { setAvatarSrc(null); return; }
    resolveAvatarUrl(avatarRaw).then((u) => { if (alive) setAvatarSrc(u); });
    return () => { alive = false; };
  }, [avatarRaw]);

  const greeting = useMemo(() => {
    const h = now.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }, [now]);

  if (!user) return null;

  const dateStr = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const timeStr = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const isPremium = tier !== "free";

  // 5-item completion: photo, @username, university, department, level
  const checks: { key: string; label: string; done: boolean; friendly: string }[] = [
    { key: "photo", label: "photo", friendly: "photo", done: !!avatarRaw?.trim() },
    { key: "username", label: "username", friendly: "@username", done: !!username?.trim() },
    { key: "university", label: "university", friendly: "university", done: !!school?.trim() },
    { key: "department", label: "department only", friendly: "department", done: !!department?.trim() },
    { key: "level", label: "level", friendly: "level", done: !!level?.trim() },
  ];
  const doneCount = checks.filter((c) => c.done).length;
  const pct = Math.round((doneCount / checks.length) * 100);
  const missing = checks.filter((c) => !c.done).map((c) => c.friendly);
  const complete = pct === 100;

  const initials = (displayName || "S")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "S";

  const showAvatar = !!avatarSrc && !avatarError;

  const copyUsername = async () => {
    if (!username) return;
    try {
      await navigator.clipboard.writeText(`@${username}`);
    } catch {
      // clipboard may be unavailable in insecure contexts — still show feedback
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section aria-label="Welcome back" className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6">
      <div className="min-w-0 rounded-2xl border border-border bg-card px-3 py-3 sm:px-4">
        {/* Row 1: avatar + full greeting + @username (no truncate — preserves 10b2914 fix) */}
        <div className="flex min-w-0 items-start gap-3 sm:items-center">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted text-sm font-bold text-foreground">
            {showAvatar ? (
              <img
                src={avatarSrc!}
                alt=""
                className="h-full w-full object-cover"
                onError={() => setAvatarError(true)}
              />
            ) : (
              <span aria-hidden="true">{initials}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[clamp(1.05rem,4.5vw,1.2rem)] font-bold leading-snug text-foreground whitespace-normal break-words [text-wrap:balance]">{greeting}, <span className="text-primary">{displayName}</span></p>
            {username ? (
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  onClick={copyUsername}
                  title="Copy my @username"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  @{username}
                  {copied ? <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-300" /> : <Copy className="h-3 w-3" />}
                  <span className="font-normal text-muted-foreground">{copied ? "Copied" : "Copy"}</span>
                </button>
                <span className="text-muted-foreground">· People find you by @username</span>
              </p>
            ) : (
              <Link to="/profile" className="mt-0.5 inline-flex text-xs font-semibold text-primary hover:underline">
                Set your @username →
              </Link>
            )}
          </div>
          {complete ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
              <Check className="h-3 w-3" /> Profile complete
            </span>
          ) : null}
        </div>
        {/* Row 2: date/time + pill + icons */}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {dateStr}</span>
            <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" /> {timeStr} · Lagos</span>
          </p>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${isPremium ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300" : "border-border bg-muted text-muted-foreground"}`}>
            <Crown className="h-3.5 w-3.5" /> {isPremium ? tierLabel(tier) : "Free"}
          </span>
          {isCreatorEmail(user.email) ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-600 dark:text-amber-300">
              Creator · Founder
            </span>
          ) : null}
          <div className="ml-auto flex items-center gap-1.5">
            <Link to="/predictor" title="Run prediction" aria-label="Run prediction" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-background text-primary hover:bg-accent"><TrendingUp className="h-4 w-4" /></Link>
            <Link to="/profile" title="View history" aria-label="View history" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground hover:bg-accent"><History className="h-4 w-4" /></Link>
            <Link to="/pricing" title="Pricing" aria-label="Pricing" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground hover:bg-accent"><GraduationCap className="h-4 w-4" /></Link>
          </div>
        </div>
        {/* Profile nudge — incomplete only, non-blocking */}
        {!complete ? (
          <div className="mt-3 rounded-xl border border-border bg-background px-3 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">
                Finish your profile — {pct}% done
              </p>
              <Link
                to="/profile"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
              >
                Complete profile <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Profile ${pct}% complete`}>
              <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Add {missing.join(", ")} so friends can add you. In 2 minutes: photo, @username, university & department.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
