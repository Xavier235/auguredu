import { useEffect, useState } from "react";
import { Loader2, MessageCircle, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { resolveAvatarUrl } from "@/lib/avatar";
import { isCreatorEmail, resolveRole, loadStoredRole } from "@/lib/roles";

type ProfileRow = {
  id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  subscription_tier?: string | null;
};

type StudyRow = Record<string, any>;

/** Read-only profile sheet for a Campus student, opened from chats and lists. */
export function ProfileSheet({
  userId,
  onClose,
}: {
  userId: string | null;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [study, setStudy] = useState<StudyRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    setLoading(true);
    setProfile(null);
    setStudy(null);
    (async () => {
      try {
        const [{ data: publicRow }, { data: studyRow }] = await Promise.all([
          (supabase as any)
            .from("profiles")
            .select("id, display_name, username, avatar_url, subscription_tier")
            .eq("id", userId)
            .maybeSingle(),
          (supabase as any)
            .from("study_profiles")
            .select("*")
            .eq("user_id", userId)
            .maybeSingle(),
        ]);
        if (!alive) return;
        setProfile((publicRow as ProfileRow) ?? null);
        setStudy((studyRow as StudyRow) ?? null);
      } catch {
        if (alive) {
          setProfile(null);
          setStudy(null);
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [userId]);

  // avatar_url may be a private-bucket path — resolve to a signed URL.
  useEffect(() => {
    let alive = true;
    setAvatarBroken(false);
    resolveAvatarUrl(profile?.avatar_url).then((u) => { if (alive) setAvatarSrc(u); });
    return () => { alive = false; };
  }, [profile?.avatar_url]);

  if (!userId) return null;

  const isSelf = user?.id === userId;
  // Role below (Creator hard-set for founder email, else stored/study role, default Student).
  const name =
    profile?.display_name ||
    study?.display_name ||
    (profile?.username ? `@${profile.username}` : "Campus student");
  const username = profile?.username || study?.username || null;
  const avatarUrl = profile?.avatar_url || null;
  // Creator (Debola) takes precedence over Student/Lecturer badges.
  const role: Role = isSelf
    ? resolveRole({ email: user?.email, stored: loadStoredRole(user?.id), subscriptionTier: (profile as any)?.subscription_tier })
    : resolveRole({ selected: (study as any)?.role, subscriptionTier: (profile as any)?.subscription_tier });
  const hasAnything = Boolean(
    profile || study?.school || study?.department || study?.level || study?.about || study?.goal || study?.courses,
  );

  const portalFacts: { label: string; value?: string | null }[] = [
    { label: "School", value: study?.school },
    { label: "Department", value: study?.department },
    { label: "Level", value: study?.level ? `${study.level} level` : null },
    { label: "Campus area", value: study?.campus_area },
    { label: "Hostel", value: study?.hostel },
    { label: "Study style", value: study?.study_style },
    { label: "Goal", value: study?.goal },
    { label: "Courses", value: study?.courses },
    { label: "Track", value: study?.track },
    { label: "Stream", value: study?.stream },
  ].filter((f) => f.value);

  const initials = (name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w: string) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Profile for ${name}`}
      className="fixed inset-0 z-[70] flex max-w-full items-end justify-center overflow-x-hidden p-2 sm:items-center sm:p-3"
    >
      <button
        type="button"
        aria-label="Close profile"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-sm"
      />
      <div className="relative w-full max-w-[calc(100vw-1rem)] overflow-x-hidden rounded-3xl border border-border bg-background text-foreground shadow-2xl sm:max-w-md">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-semibold">Student profile</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="rounded-full p-1.5 hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75dvh] min-w-0 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading profile
            </div>
          ) : (
            <>
              <div className="flex items-center gap-4">
                {avatarSrc && !avatarBroken ? (
                  <img
                    src={avatarSrc}
                    alt={name}
                    className="h-16 w-16 shrink-0 rounded-full object-cover"
                    loading="lazy"
                    decoding="async"
                    onError={() => setAvatarBroken(true)}
                  />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xl font-bold text-primary">
                    {initials || "?"}
                  </span>
                )}
                <div className="min-w-0 max-w-full flex-1">
                  <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold">
                    <span className="max-w-[14rem] truncate">{name}{isSelf ? " (You)" : ""}</span>
                  </h2>
                  <span className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${role === "Creator" ? "border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300" : "border-border bg-muted text-muted-foreground"}`}>
                    {role === "Creator" ? "Creator · Founder" : role}
                  </span>
                  {username ? (
                    <p className="text-sm font-semibold text-primary">@{username}</p>
                  ) : (
                    <p className="text-sm text-muted-foreground">No username set</p>
                  )}
                  {study?.about && (
                    <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{study.about}</p>
                  )}
                </div>
              </div>

              {!hasAnything ? (
                <div className="mt-5 rounded-2xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                  <p className="font-semibold text-foreground">
                    {isSelf ? "You haven't set up your student profile yet." : "This student hasn't set up a profile yet."}
                  </p>
                  <p className="mt-1">
                    {isSelf
                      ? "Add your school, department and bio in Settings so classmates can see who you are."
                      : "You can still message them — once they set up their profile, their school and department will show here."}
                  </p>
                </div>
              ) : (
                <dl className="mt-5 space-y-3">
                  {portalFacts.map((f) => (
                    <div key={f.label} className="flex items-start justify-between gap-4 border-b border-border/60 pb-2 last:border-0">
                      <dt className="min-w-0 max-w-[45%] shrink-0 break-words text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {f.label}
                      </dt>
                      <dd className="min-w-0 max-w-[55%] break-words text-right text-sm font-medium text-foreground [overflow-wrap:anywhere]">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {!isSelf && (
                <Link
                  to="/campus/chat/$thread"
                  params={{ thread: `dm-${userId}` }}
                  onClick={onClose}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-bold text-primary-foreground hover:opacity-90"
                >
                  <MessageCircle className="h-4 w-4" /> Message
                </Link>
              )}

              {isSelf && (
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-muted px-4 py-3 text-sm font-bold text-foreground hover:bg-accent"
                >
                  Close
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
