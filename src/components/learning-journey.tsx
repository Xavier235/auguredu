import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { inferAcademicStage, findTimetable, examTimelineChip, StageSuggestion } from "@/lib/academic-stage";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function LearningJourney() {
  const { user } = useAuth();
  const [sug, setSug] = useState<StageSuggestion | null>(null);
  const [chip, setChip] = useState("");
  const [auto, setAuto] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (!user) { setLoading(false); return; }
      try {
        const { data } = await supabase.from("study_profiles").select("track, department, level, school, created_at").eq("user_id", user.id).maybeSingle();
        const d: any = data ?? {};
        const profile: any = { study_type: d.track, track: d.track, level: d.level, department: d.department, school: d.school, created_at: d.created_at };
        setSug(inferAcademicStage(profile, {}));
        const row = findTimetable(String(d.track || "university"), d.school, null);
        setChip(examTimelineChip(row));
        try {
          const { data: st } = await supabase.from("academic_stage_state").select("auto_update, dismissed_until").eq("user_id", user.id).maybeSingle();
          if (st?.auto_update) setAuto(true);
        } catch {}
      } catch { setChip("Exam date not officially published yet — Augur can look it up online for you."); }
      setLoading(false);
    })();
  }, [user]);

  const confirm = async () => {
    if (!user || !sug?.suggestedTrack) return;
    try {
      await supabase.from("study_profiles").update({ track: sug.suggestedTrack, ...(sug.suggestedLevel ? { level: sug.suggestedLevel } : {}) }).eq("user_id", user.id);
      await supabase.from("academic_stage_state").upsert({ user_id: user.id, current_stage: sug.suggestedNext, last_confirmed_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      toast.success("Stage updated — Augur will plan around your new level now.");
      setSug(null);
    } catch { toast.error("Could not update — try again."); }
  };

  if (loading || !sug) return <div className="glass rounded-3xl p-6"><p className="text-sm text-muted-foreground">Your learning journey<span className="block mt-1 text-xs">{chip || "Loading your exam timeline…"}</span></p></div>;

  return (
    <div className="glass rounded-3xl p-6 mb-8">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">Your learning journey</p>
      <p className="mt-1 font-semibold">Now: {sug.currentStage}</p>
      <p className="mt-1 text-sm text-muted-foreground">{chip || "Exam timeline coming up."}</p>
      {sug.suggestedNext ? (
        <div className="mt-3 rounded-2xl border border-primary/30 p-4">
          <p className="text-sm">{sug.reason}</p>
          <p className="text-xs text-muted-foreground mt-1">{sug.signals.join(" ")}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={confirm}>{sug.buttonLabel ?? "Yes, switch"}</Button>
            <Button size="sm" variant="outline" onClick={() => setSug(null)}>Not yet</Button>
          </div>
        </div>
      ) : <p className="mt-1 text-sm text-muted-foreground">{sug.reason}</p>}
      <label className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
        <input type="checkbox" checked={auto} onChange={async (e) => { setAuto(e.target.checked); if (user) { try { await supabase.from("academic_stage_state").upsert({ user_id: user.id, auto_update: e.target.checked, updated_at: new Date().toISOString() }, { onConflict: "user_id" }); } catch {} } }} />
        Auto-update my level when Augur spots a move (off by default)
      </label>
    </div>
  );
}
