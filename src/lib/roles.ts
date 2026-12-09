export type Role = "Creator" | "Student" | "Lecturer";

export const CREATOR_EMAIL = "ayindeadebola9@gmail.com";

export function isCreatorEmail(email: string | null | undefined): boolean {
  return (email || "").trim().toLowerCase() === CREATOR_EMAIL;
}

/**
 * Roles: Creator (founder), Student (default), Lecturer.
 * Creator is hard-set for the founder account and can never be overridden
 * by tier (subscription) or a stored selection. New users default to Student.
 */
export function resolveRole(opts: {
  email?: string | null;
  selected?: string | null;
  stored?: string | null;
  subscriptionTier?: string | null;
}): Role {
  if (isCreatorEmail(opts.email)) return "Creator";
  const pick = (opts.selected || opts.stored || "").trim();
  if (pick === "Lecturer" || pick === "Student") return pick;
  if ((opts.subscriptionTier || "").trim().toLowerCase() === "lecturer") return "Lecturer";
  return "Student";
}

export const ROLE_SUBTITLE: Record<Role, string> = {
  Creator: "Founder of AugurEdu",
  Lecturer: "Lecturer · AugurEdu",
  Student: "",
};

const ROLE_KEY = (uid: string) => `auguredu_role_${uid}`;

export function loadStoredRole(uid: string | null | undefined): string | null {
  if (!uid) return null;
  try {
    return localStorage.getItem(ROLE_KEY(uid));
  } catch {
    return null;
  }
}

export function saveStoredRole(uid: string | null | undefined, role: Role) {
  if (!uid) return;
  try {
    localStorage.setItem(ROLE_KEY(uid), role);
  } catch {}
}
