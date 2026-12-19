import { supabase } from "@/integrations/supabase/client";

// Study-profile data helpers shared by Settings and Campus. Kept free of the
// catalogue-heavy form component so Campus can load a profile without pulling
// the full department list into its initial bundle.

export type StudyProfile = {
  user_id: string;
  school: string;
  department: string;
  level: string;
  campus_area: string;
  hostel: string;
  study_style: string;
  availability: string;
  about: string;
  contact_handle: string;
  discoverable: boolean;
  courses: string;
  goal: string;
  days: string;
  track?: string;
  stream?: string;
};

export const EMPTY_PROFILE: StudyProfile = {
  user_id: "",
  school: "",
  department: "",
  level: "100",
  campus_area: "",
  hostel: "",
  study_style: "mixed",
  availability: "",
  about: "",
  contact_handle: "",
  discoverable: true,
  courses: "",
  goal: "",
  days: "",
};

export const splitList = (v: string) =>
  (v ?? "")
    .split(/[,\n;]+/)
    .map((x) => x.trim().toUpperCase().replace(/\s+/g, " "))
    .filter(Boolean);

const LS_PROFILE_KEY = (uid: string) => `auguredu_study_profile_${uid}`;
function readLocalProfile(uid: string): StudyProfile | null {
  try {
    const raw = localStorage.getItem(LS_PROFILE_KEY(uid));
    return raw ? { ...EMPTY_PROFILE, ...(JSON.parse(raw) as StudyProfile) } : null;
  } catch { return null; }
}
export function writeLocalProfile(uid: string, obj: StudyProfile) {
  try { localStorage.setItem(LS_PROFILE_KEY(uid), JSON.stringify(obj)); } catch {}
}
export function isMissingTableError(err: any): boolean {
  if (!err) return false;
  const msg = String(err.message ?? "");
  return err.code === "PGRST205" || /schema cache|Could not find the table/i.test(msg);
}


/** Loads the signed-in student's campus study profile row (or null). */
export async function fetchStudyProfile(userId: string): Promise<StudyProfile | null> {
  const { data, error } = await supabase.from("study_profiles").select("*").eq("user_id", userId).maybeSingle();
  if (error) {
    return readLocalProfile(userId);
  }
  if (!data) return readLocalProfile(userId);
  const merged = { ...EMPTY_PROFILE, ...(data as any) };
  writeLocalProfile(userId, merged);
  return merged;
}

/** One-line summary used on the Campus page card. */
export function studyProfileSummary(p: StudyProfile): string {
  const bits = [
    p.school,
    p.department,
    p.level && `${p.level} level`,
    p.campus_area,
    p.goal,
  ].filter(Boolean);
  return bits.length ? bits.join(" · ") : "";
}
