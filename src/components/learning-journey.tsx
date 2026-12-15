import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { inferAcademicStage, findTimetable, examTimelineChip, StageSuggestion } from "@/lib/academic-stage";
import { toast } from "sonner";

// Auto-update university level is ALWAYS ON (owner rule): when Augur spots a
// stage move, the switch happens automatically — no toggle, no manual tap.
// A notice can be dismissed, but the switch itself never waits. Level-only
// moves inside university keep a ~120-day cooldown (stored in
// academic_stage_state.last_confirmed_at) so a new session never skips a
// whole year in one day. Track changes (JAMB -> University etc.) apply
// immediately.

export function LearningJourney() {
  const { user } = useAuth();
  const [notice, setNotice] = useState<StageSuggestion | null>(null);
  const [currentStage, setCurrentStage] = useState("");
  const [reason, setReason] = useState("Your stage looks right for now. Keep going!");
  const [chip, setChip] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (!user) { setLoading(false); return; }
      try {
        const { data } = await supabase.from("study_profiles").select("track, department, level, school, created_at").eq("user_id", user.id).maybeSingle();
        const d: any = data ?? {};
        // profiles has no exam_date column (verified live: 42703 column does
        // not exist) - exam dates come from the timetable lookup below, so
        // examDate stays null here rather than firing a query that always 400s.
        const examDate: string | null = null;
        const profile: any = { study_type: d.track, track: d.track, level: d.level, department: d.department, school: d.school, created_at: d.created_at, exam_date: examDate };
        const daysActive = d.created_at ? Math.max(0, Math.floor((Date.now() - new Date(d.created_at).getTime()) / 86400000)) : null;
        const sug = inferAcademicStage(profile, { examDate, daysActive });
        setCurrentStage(sug.currentStage);
        setChip(examTimelineChip(findTimetable(String(d.track || "university"), d.school, null)));
        if (sug.suggestedNext && sug.suggestedTrack) {
          let lastConfirmed: string | null = null;
          try {
            const { data: st } = await supabase.from("academic_stage_state").select("last_confirmed_at").eq("user_id", user.id).maybeSingle();
            lastConfirmed = (st as any)?.last_confirmed_at ?? null;
          } catch {}
          const levelOnly = String(d.track || "university") === String(sug.suggestedTrack);
          const daysSinceSwitch = lastConfirmed
            ? Math.floor((Date.now() - new Date(lastConfirmed).getTime()) / 86400000)
            : null;
          const cooledDown = !levelOnly || daysSinceSwitch === null || daysSinceSwitch >= 120;
          if (cooledDown) {
            try {
              await supabase.from("study_profiles").update({ track: sug.suggestedTrack, ...(sug.suggestedLevel ? { level: sug.suggestedLevel } : {}) }).eq("user_id", user.id);
              await supabase.from("academic_stage_state").upsert({ user_id: user.id, current_stage: sug.suggestedNext, last_confirmed_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
              try {
                await supabase.from("academic_stage_events").insert({ user_id: user.id, from_stage: sug.currentStage, to_stage: sug.suggestedNext, trigger_reason: "auto level update (always on)" });
              } catch {}
              setCurrentStage(sug.suggestedNext ?? sug.currentStage);
              setNotice(sug);
              toast.success(`Now: ${sug.suggestedNext} — your quizzes and Beat Augur updated automatically.`);
            } catch {
              setReason("Augur spotted a stage move — open your profile to confirm your setup if anything feels off.");
            }
          } else {
            setReason("Your stage looks right for now. Keep going!");
          }
        } else {
          setReason(sug.reason);
        }
      } catch { setChip("Exam date not officially published yet — Augur can look it up online for you."); }
      setLoading(false);
    })();
  }, [user]);

  if (loading) return <div className="glass rounded-3xl p-6"><p className="text-sm text-muted-foreground">Your learning journey<span className="block mt-1 text-xs">{chip || "Loading your exam timeline…"}</span></p></div>;

  return (
    <div className="glass rounded-3xl p-6 mb-8">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">Your learning journey</p>
      <p className="mt-1 font-semibold">Now: {currentStage || "University · 100 level"}</p>
      <p className="mt-1 text-sm text-muted-foreground">{chip || "Exam timeline coming up."}</p>
      {notice ? (
        <div className="mt-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
          <p className="text-sm font-semibold">You are now {notice.suggestedNext} — your quizzes and Beat Augur difficulty updated automatically. This always stays on.</p>
          <p className="text-xs text-muted-foreground mt-1">{notice.reason}</p>
          <button type="button" onClick={() => setNotice(null)} className="mt-2 text-xs font-semibold text-primary underline underline-offset-2">Got it</button>
        </div>
      ) : <p className="mt-1 text-sm text-muted-foreground">{reason}</p>}
      <p className="mt-2 text-[11px] text-muted-foreground">Auto-update is always on: when your level moves, Augur switches your quizzes and halls with no manual step.</p>
    </div>
  );
}
