// Nigerian universities — JAMB course predictor

export type OLevelGrade = "A1" | "B2" | "B3" | "C4" | "C5" | "C6" | "D7" | "E8" | "F9";

export type PredictorInput = {
  universityId: string;
  jambScore: number; // 0-400
  postUtmeScore: number; // 0-100
  oLevelGrades: OLevelGrade[]; // 5 core subjects (English, Maths, + 3 relevant)
  subjectCombo: string; // "science" | "arts" | "commercial"
  isIndigene: boolean; // indigene of the university's host state
  interests: string[];
};

export type CoursePrediction = {
  course: string;
  faculty: string;
  // null = no published course cutoff on file; shown as "not published".
  cutoff: number | null;
  oLevelRequired: string;
  admissionChance: number;
  fit: number;
  verdict: "Very High" | "High" | "Moderate" | "Low" | "Very Low";
};

export type ScoreBreakdownItem = {
  label: string;
  value: number;
  weight: number;
  detail: string;
};

export type PredictorResult = {
  universityId: string;
  universityName: string;
  generalCutoff: number | null;
  cutoffStatus: "sourced" | "existing" | "not-published";
  cutoffSourceYear?: number;
  formulaAssumed: boolean;
  aggregateScore: number;
  jambPercent: number;
  oLevelPoints: number;
  topCourses: CoursePrediction[];
  alternativeCourses: CoursePrediction[];
  breakdown: ScoreBreakdownItem[];
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
};

// ─── Universities ────────────────────────────────────────────────
// To add a new university: append an entry to UNIVERSITIES below.
// The predictor automatically picks it up — no other files need to change.
export type University = {
  id: string;
  name: string;
  shortName: string;
  type: "Federal" | "State" | "Private";
  state: string;
  // Screening weights (must sum to 100)
  formula: { jamb: number; postUtme: number; oLevel: number };
  // Competitiveness adjustment added to every base cutoff
  competitivenessMod: number;
  // Bonus JAMB marks given to host-state indigenes
  indigeneBonus: number;
  // General minimum JAMB cutoff this uni accepts, or null when no verifiable
  // published general cutoff was found in official sources (see the
  // NUC-EXPANSION block below). null is shown as "not published", never guessed.
  generalCutoff: number | null;
  // "sourced" = cutoffSource gives the official source + admission year.
  // "existing" = one of the original 40 entries, retained unchanged.
  // "not-published" = generalCutoff is null.
  cutoffStatus?: "sourced" | "existing" | "not-published";
  cutoffSource?: { label: string; url: string; year: number };
  // true when screening weights are assumed (neutral 50/30/20): no published
  // weighting for this university was applied.
  formulaAssumed?: boolean;
  notes?: string;
};

export const UNIVERSITIES: University[] = [
  // ── Federal ──────────────────────────────────────────────
  { id: "unilag", name: "University of Lagos", shortName: "UNILAG", type: "Federal", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 15, indigeneBonus: 0, generalCutoff: 200, cutoffStatus: "existing" },
  { id: "ui", name: "University of Ibadan", shortName: "UI", type: "Federal", state: "Oyo", formula: { jamb: 60, postUtme: 40, oLevel: 0 }, competitivenessMod: 20, indigeneBonus: 0, generalCutoff: 200, cutoffStatus: "existing", notes: "UI: 60% JAMB + 40% Post-UTME (O'Level for eligibility only)." },
  { id: "oau", name: "Obafemi Awolowo University", shortName: "OAU", type: "Federal", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 10, indigeneBonus: 0, generalCutoff: 200, cutoffStatus: "existing" },
  { id: "unn", name: "University of Nigeria, Nsukka", shortName: "UNN", type: "Federal", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 8, indigeneBonus: 0, generalCutoff: 200, cutoffStatus: "existing" },
  { id: "unilorin", name: "University of Ilorin", shortName: "UNILORIN", type: "Federal", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 5, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "uniben", name: "University of Benin", shortName: "UNIBEN", type: "Federal", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 8, indigeneBonus: 0, generalCutoff: 200, cutoffStatus: "existing" },
  { id: "uniabuja", name: "University of Abuja", shortName: "UNIABUJA", type: "Federal", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 5, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "abu", name: "Ahmadu Bello University", shortName: "ABU", type: "Federal", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 5, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "futa", name: "Federal University of Technology, Akure", shortName: "FUTA", type: "Federal", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing", notes: "Tech-focused: Engineering, Sciences, Tech." },
  { id: "funaab", name: "Federal University of Agriculture, Abeokuta", shortName: "FUNAAB", type: "Federal", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "futminna", name: "Federal University of Technology, Minna", shortName: "FUTMinna", type: "Federal", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 0, generalCutoff: 170, cutoffStatus: "existing" },
  { id: "futo", name: "Federal University of Technology, Owerri", shortName: "FUTO", type: "Federal", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "uniport", name: "University of Port Harcourt", shortName: "UNIPORT", type: "Federal", state: "Rivers", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 5, indigeneBonus: 0, generalCutoff: 200, cutoffStatus: "existing" },
  { id: "unical", name: "University of Calabar", shortName: "UNICAL", type: "Federal", state: "Cross River", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "uniuyo", name: "University of Uyo", shortName: "UNIUYO", type: "Federal", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "unijos", name: "University of Jos", shortName: "UNIJOS", type: "Federal", state: "Plateau", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "unimaid", name: "University of Maiduguri", shortName: "UNIMAID", type: "Federal", state: "Borno", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 0, generalCutoff: 170, cutoffStatus: "existing" },
  { id: "buk", name: "Bayero University, Kano", shortName: "BUK", type: "Federal", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "udus", name: "Usmanu Danfodiyo University, Sokoto", shortName: "UDUS", type: "Federal", state: "Sokoto", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 0, generalCutoff: 170, cutoffStatus: "existing" },
  { id: "fulafia", name: "Federal University, Lafia", shortName: "FULafia", type: "Federal", state: "Nasarawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -10, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "existing" },
  { id: "fuoye", name: "Federal University, Oye-Ekiti", shortName: "FUOYE", type: "Federal", state: "Ekiti", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -10, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "existing" },

  // ── State ────────────────────────────────────────────────
  { id: "lasu", name: "Lagos State University", shortName: "LASU", type: "State", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 8, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "oou", name: "Olabisi Onabanjo University", shortName: "OOU", type: "State", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 8, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "eksu", name: "Ekiti State University", shortName: "EKSU", type: "State", state: "Ekiti", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -10, indigeneBonus: 8, generalCutoff: 160, cutoffStatus: "existing" },
  { id: "lautech", name: "Ladoke Akintola University of Technology", shortName: "LAUTECH", type: "State", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 5, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "ksu", name: "Kogi State University, Anyigba", shortName: "KSU", type: "State", state: "Kogi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -10, indigeneBonus: 8, generalCutoff: 160, cutoffStatus: "existing" },
  { id: "delsu", name: "Delta State University, Abraka", shortName: "DELSU", type: "State", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 8, generalCutoff: 170, cutoffStatus: "existing" },
  { id: "rsu", name: "Rivers State University", shortName: "RSU", type: "State", state: "Rivers", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 8, generalCutoff: 170, cutoffStatus: "existing" },
  { id: "imsu", name: "Imo State University", shortName: "IMSU", type: "State", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 8, generalCutoff: 170, cutoffStatus: "existing" },
  { id: "absu", name: "Abia State University, Uturu", shortName: "ABSU", type: "State", state: "Abia", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -10, indigeneBonus: 8, generalCutoff: 160, cutoffStatus: "existing" },
  { id: "ebsu", name: "Ebonyi State University", shortName: "EBSU", type: "State", state: "Ebonyi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -10, indigeneBonus: 8, generalCutoff: 160, cutoffStatus: "existing" },
  { id: "kasu", name: "Kaduna State University", shortName: "KASU", type: "State", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -10, indigeneBonus: 8, generalCutoff: 160, cutoffStatus: "existing" },

  // ── Private ──────────────────────────────────────────────
  { id: "covenant", name: "Covenant University", shortName: "Covenant", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 5, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing", notes: "Private — no indigene bias." },
  { id: "babcock", name: "Babcock University", shortName: "Babcock", type: "Private", state: "Ogun", formula: { jamb: 60, postUtme: 20, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "existing" },
  { id: "redeemers", name: "Redeemer's University", shortName: "RUN", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "existing" },
  { id: "abuad", name: "Afe Babalola University, Ado-Ekiti", shortName: "ABUAD", type: "Private", state: "Ekiti", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "pau", name: "Pan-Atlantic University", shortName: "PAU", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 5, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "existing" },
  { id: "bowen", name: "Bowen University", shortName: "Bowen", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: -5, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "existing" },
  { id: "lcu", name: "Lead City University", shortName: "LCU", type: "Private", state: "Oyo", formula: { jamb: 60, postUtme: 20, oLevel: 20 }, competitivenessMod: -10, indigeneBonus: 0, generalCutoff: 150, cutoffStatus: "existing" },
  { id: "caleb", name: "Caleb University", shortName: "Caleb", type: "Private", state: "Lagos", formula: { jamb: 60, postUtme: 20, oLevel: 20 }, competitivenessMod: -10, indigeneBonus: 0, generalCutoff: 150, cutoffStatus: "existing" },
  // NUC-EXPANSION-START
  // ── NUC full list (added 2026-12-12) ─────────────────────
  // Source: National Universities Commission (NUC) official tables —
  //   https://www.nuc.edu.ng/nigerian-univerisities/federal-univeristies/ (77)
  //   https://www.nuc.edu.ng/nigerian-univerisities/state-univerisity/ (69)
  //   https://www.nuc.edu.ng/nigerian-univerisities/private-univeristies/ (209)
  // Existing entries above are unchanged (cutoffStatus "existing").
  // New entries: existence/type are NUC-sourced (above). Screening weights are
  // neutral/assumed (50/30/20, competitivenessMod 0, indigeneBonus 0,
  // formulaAssumed: true) - no published weighting is applied for these schools.
  // General cutoffs: 112 of the 315 carry a sourced value from JAMB's official
  // "Minimum Score Submitted by Institutions" table (June 2020 submission for
  // the 2020 admission cycle;
  // https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf
  // checked 2026-12-12 via its archived copy), recorded per entry with
  // cutoffSource {url, year}. The other 203 have generalCutoff: null with
  // cutoffStatus "not-published": no verifiable per-institution general cutoff
  // was found in official sources checked. (JAMB's 2025 policy meeting set a
  // 150 national benchmark for universities -
  // https://www.jamb.gov.ng/Bulletin/2025/JAMBulletin_14-07-2025.pdf - a floor,
  // not each university's own cutoff, so it is not stored as generalCutoff.)
  // 2020 values will have moved since; confirm the current year with JAMB.

  // ── Federal (NUC append) ──
  { id: "abubakar-tafawa-balewa-university-bauchi", name: "Abubakar Tafawa Balewa University, Bauchi", shortName: "ATBU", type: "Federal", state: "Bauchi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-gashua-yobe", name: "Federal University Gashua, Yobe", shortName: "FUG", type: "Federal", state: "Yobe", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-of-petroleum-resources-effurun", name: "Federal University of Petroleum Resources, Effurun", shortName: "FUPR", type: "Federal", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-dutse", name: "Federal University, Dutse", shortName: "FUD", type: "Federal", state: "Jigawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-dutsin-ma-katsina", name: "Federal University, Dutsin-Ma, Katsina", shortName: "FUDM", type: "Federal", state: "Katsina", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-kashere", name: "Federal University, Kashere", shortName: "FUK", type: "Federal", state: "Gombe", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-lokoja", name: "Federal University, Lokoja", shortName: "FUL", type: "Federal", state: "Kogi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "alex-ekwueme-university-ndufu-alike", name: "Alex Ekwueme University, Ndufu-Alike", shortName: "AEU", type: "Federal", state: "Ebonyi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-otuoke-bayelsa", name: "Federal University, Otuoke, Bayelsa", shortName: "FUOB", type: "Federal", state: "Bayelsa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-wukari", name: "Federal University, Wukari", shortName: "FUW", type: "Federal", state: "Taraba", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-birnin-kebbi", name: "Federal University, Birnin Kebbi", shortName: "FUBK", type: "Federal", state: "Kebbi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-gusau-zamfara", name: "Federal University, Gusau Zamfara", shortName: "FUGZ", type: "Federal", state: "Zamfara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "michael-okpara-university-of-agricultural-umudike", name: "Michael Okpara University of Agricultural Umudike", shortName: "MOUAU", type: "Federal", state: "Abia", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "modibbo-adama-university-of-technology-yola", name: "Modibbo Adama University of Technology, Yola", shortName: "MAUT", type: "Federal", state: "Adamawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "national-open-university-of-nigeria-abuja", name: "National Open University of Nigeria, Abuja", shortName: "NOUN", type: "Federal", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "nigeria-police-academy-wudil", name: "Nigeria Police Academy Wudil", shortName: "NPAW", type: "Federal", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "nigerian-defence-academy-kaduna", name: "Nigerian Defence Academy Kaduna", shortName: "NDAK", type: "Federal", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "nnamdi-azikiwe-university-awka", name: "Nnamdi Azikiwe University, Awka", shortName: "NAU", type: "Federal", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "joseph-sarwuan-tarka-university-makurdi", name: "Joseph Sarwuan Tarka University, Makurdi", shortName: "JSTU", type: "Federal", state: "Benue", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 170, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "nigerian-maritime-university-okerenkoko", name: "Nigerian Maritime University Okerenkoko", shortName: "NMUO", type: "Federal", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 170, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "air-force-institute-of-technology-kaduna", name: "Air Force Institute of Technology, Kaduna", shortName: "AFIT", type: "Federal", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "nigerian-army-university-biu", name: "Nigerian Army University Biu", shortName: "NAUB", type: "Federal", state: "Borno", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-of-health-sciences-otukpo", name: "Federal University of Health Sciences, Otukpo", shortName: "FUHS", type: "Federal", state: "Benue", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-agriculture-zuru", name: "Federal University of Agriculture, Zuru", shortName: "FUA", type: "Federal", state: "Kebbi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-technology-babura", name: "Federal University of Technology, Babura", shortName: "FUT", type: "Federal", state: "Jigawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-technology-ikot-abasi", name: "Federal University of Technology, Ikot Abasi", shortName: "FUTIA", type: "Federal", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-health-sciences-azare", name: "Federal University of Health Sciences, Azare", shortName: "FUHSA", type: "Federal", state: "Bauchi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-health-sciences-ila-orangun", name: "Federal University of Health Sciences, Ila Orangun", shortName: "FUHSIO", type: "Federal", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "david-nweze-umahi-federal-university-of-medical-sciences-uburu", name: "David Nweze Umahi Federal University of Medical Sciences, Uburu", shortName: "DNUFUMS", type: "Federal", state: "Ebonyi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "admiralty-university-ibusa", name: "Admiralty University Ibusa", shortName: "AUI", type: "Federal", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-of-transportation-daura-katsina", name: "Federal University of Transportation Daura, Katsina", shortName: "FUTD", type: "Federal", state: "Katsina", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "african-aviation-and-aerospace-university", name: "African Aviation and Aerospace University", shortName: "AAAU", type: "Federal", state: "Nigeria", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "national-university-of-science-and-technology-abuja", name: "National University of Science and Technology, Abuja", shortName: "NUST", type: "Federal", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-agriculture-bassam-biri-bayelsa", name: "Federal University of Agriculture Bassam-Biri, Bayelsa", shortName: "FUABB", type: "Federal", state: "Bayelsa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-health-sciences-kwale", name: "Federal University of Health Sciences Kwale", shortName: "FUHSK", type: "Federal", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-health-sciences-katsina", name: "Federal University of Health Sciences, Katsina", shortName: "Federal University of Health Sciences, Katsina", type: "Federal", state: "Katsina", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-agriculture-mubi", name: "Federal University of Agriculture, Mubi", shortName: "FUAM", type: "Federal", state: "Adamawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-education-zaria", name: "Federal University of Education, Zaria", shortName: "FUE", type: "Federal", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "alvan-ikoku-federal-university-of-education-owerri", name: "Alvan Ikoku Federal University of Education, Owerri", shortName: "AIFUE", type: "Federal", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "yusuf-maitama-sule-federal-university-of-education-kano", name: "Yusuf Maitama Sule Federal University of Education, Kano", shortName: "YMSFUE", type: "Federal", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "adeyemi-federal-university-of-education-ondo", name: "Adeyemi Federal University of Education, Ondo", shortName: "AFUE", type: "Federal", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-allied-health-sciences-enugu", name: "Federal University of Allied Health Sciences, Enugu", shortName: "FUAHS", type: "Federal", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-medicine-and-medical-sciences-abeokuta", name: "Federal University of Medicine and Medical Sciences, Abeokuta", shortName: "FUMMS", type: "Federal", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-education-pankshin", name: "Federal University of Education Pankshin", shortName: "FUEP", type: "Federal", state: "Plateau", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-education-kontagora", name: "Federal University of Education Kontagora", shortName: "FUEK", type: "Federal", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "university-of-maritime-studies-oron", name: "University of Maritime Studies, Oron", shortName: "UMS", type: "Federal", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-environment-and-technology-tai-town-ogoniland", name: "Federal University of Environment and Technology, Tai Town, Ogoniland", shortName: "FUET", type: "Federal", state: "Rivers", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-applied-sciences-kachia", name: "Federal University of Applied Sciences, Kachia", shortName: "FUAS", type: "Federal", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "tai-solarin-federal-university-of-education-ijagun-ijebu-ode", name: "Tai Solarin Federal University of Education, Ijagun, Ijebu Ode", shortName: "TSFUE", type: "Federal", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 170, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "federal-university-of-agriculture-and-developmental-studies-iragbuji", name: "Federal University of Agriculture and Developmental Studies, Iragbuji", shortName: "FUADS", type: "Federal", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-technology-and-environmental-studies-iyin-ekiti", name: "Federal University of Technology and Environmental Studies, Iyin-Ekiti", shortName: "FUTES", type: "Federal", state: "Ekiti", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-agriculture-and-technology-okeho", name: "Federal University of Agriculture and Technology Okeho", shortName: "FUATO", type: "Federal", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-health-science-and-technology-tsafe", name: "Federal University of Health Science and Technology, Tsafe", shortName: "FUHST", type: "Federal", state: "Zamfara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-agriculture-and-technology-obio-akpa-akwa-ibom-state", name: "Federal University of Agriculture and Technology Obio-Akpa", shortName: "FUATOAAIS", type: "Federal", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-science-and-technology-epe", name: "Federal University of Science and Technology, Epe", shortName: "FUST", type: "Federal", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "federal-university-of-science-and-technology-kabo-kano", name: "Federal University of Science and Technology, Kabo, Kano", shortName: "FUSTKK", type: "Federal", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },

  // ── State (NUC append) ──
  { id: "ambrose-alli-university-ekpoma", name: "Ambrose Alli University, Ekpoma", shortName: "AAU", type: "State", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "enugu-state-university-of-science-and-technology-enugu", name: "Enugu State University of Science and Technology, Enugu", shortName: "ESUST", type: "State", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "rev-fr-moses-orshio-adasu-makurdi", name: "Rev. Fr. Moses Orshio Adasu, Makurdi", shortName: "RFMOAM", type: "State", state: "Benue", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "adekunle-ajasin-university-akungba", name: "Adekunle Ajasin University, Akungba", shortName: "AAUA", type: "State", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "chukwuemeka-odumegwu-ojukwu-university-uli", name: "Chukwuemeka Odumegwu Ojukwu University, Uli", shortName: "COOU", type: "State", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "aliko-dangote-university-of-science-and-technology-wudil", name: "Aliko Dangote University of Science & Technology, Wudil", shortName: "ADUST", type: "State", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "niger-delta-university-yenagoa", name: "Niger Delta University Yenagoa", shortName: "NDUY", type: "State", state: "Bayelsa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "adamawa-state-university-mubi", name: "Adamawa State University Mubi", shortName: "ASUM", type: "State", state: "Adamawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "nasarawa-state-university-keffi", name: "Nasarawa State University Keffi", shortName: "NSUK", type: "State", state: "Nasarawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "university-of-cross-river-state-calabar", name: "University of Cross River State, Calabar", shortName: "UCRS", type: "State", state: "Cross River", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "gombe-state-univeristy-gombe", name: "Gombe State Univeristy, Gombe", shortName: "GSU", type: "State", state: "Gombe", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "ibrahim-badamasi-babangida-university-lapai", name: "Ibrahim Badamasi Babangida University, Lapai", shortName: "IBBU", type: "State", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 170, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "plateau-state-university-bokkos", name: "Plateau State University Bokkos", shortName: "PSUB", type: "State", state: "Plateau", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 170, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "yobe-state-university-damaturu", name: "Yobe State University, Damaturu", shortName: "YSU", type: "State", state: "Yobe", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "kebbi-state-university-of-science-and-technology-aliero", name: "Kebbi State University of Science and Technology, Aliero", shortName: "KSUST", type: "State", state: "Kebbi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "umar-musa-yar-adua-university-katsina", name: "Umar Musa Yar' Adua University Katsina", shortName: "UMYAUK", type: "State", state: "Katsina", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "osun-state-university-osogbo", name: "Osun State University Osogbo", shortName: "OSUO", type: "State", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "olusegun-agagu-university-of-sc-and-tech-okitipupa-ondo", name: "Olusegun Agagu University of Sc. & Tech., Okitipupa, Ondo", shortName: "OAUST", type: "State", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "taraba-state-university-jalingo", name: "Taraba State University, Jalingo", shortName: "TSU", type: "State", state: "Taraba", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "kwara-state-university-ilorin", name: "Kwara State University, Ilorin", shortName: "KSUI", type: "State", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "sokoto-state-university", name: "Sokoto State University", shortName: "SSU", type: "State", state: "Sokoto", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "akwa-ibom-state-university-ikot-akpaden", name: "Akwa Ibom State University, Ikot Akpaden", shortName: "AISU", type: "State", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "ignatius-ajuru-university-of-education-rumuolumeni", name: "Ignatius Ajuru University of Education,Rumuolumeni", shortName: "IAUE", type: "State", state: "Rivers", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "bauchi-state-university-gadau", name: "Bauchi State University, Gadau", shortName: "BSU", type: "State", state: "Bauchi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "northwest-university-kano", name: "Northwest University Kano", shortName: "NUK", type: "State", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "first-technical-university-ibadan", name: "First Technical University Ibadan", shortName: "FTUI", type: "State", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "sule-lamido-university-kafin-hausa-jigawa", name: "Sule Lamido University, Kafin Hausa, Jigawa", shortName: "SLU", type: "State", state: "Jigawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "university-of-medical-sciences-ondo-city", name: "University of Medical Sciences, Ondo City", shortName: "UMSOC", type: "State", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "edo-state-university-iyamho", name: "Edo State University, Iyamho", shortName: "ESU", type: "State", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "kingsley-ozumba-mbadiwe-university-ogboko", name: "Kingsley Ozumba Mbadiwe University Ogboko", shortName: "KOMUO", type: "State", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "university-of-africa-toru-orua", name: "University of Africa Toru Orua", shortName: "UATO", type: "State", state: "Bayelsa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "kashim-ibrahim-university-maiduguri", name: "Kashim Ibrahim University, Maiduguri", shortName: "KIU", type: "State", state: "Borno", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "moshood-abiola-university-of-science-and-technology-abeokuta", name: "Moshood Abiola University of Science and Technology Abeokuta", shortName: "MAUSTA", type: "State", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "zamfara-state-university", name: "Zamfara State University", shortName: "ZSU", type: "State", state: "Zamfara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "bayelsa-medical-university", name: "Bayelsa Medical University", shortName: "BMU", type: "State", state: "Nigeria", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "university-of-agriculture-and-environmental-sciences-umuagwo", name: "University of Agriculture and Environmental Sciences Umuagwo", shortName: "UAESU", type: "State", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "confluence-university-of-science-and-technology-osara-kogi", name: "Confluence University of Science and Technology Osara, Kogi", shortName: "CUSTO", type: "State", state: "Kogi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "bamidele-olumilua-university-of-science-and-technology-ikere", name: "Bamidele Olumilua University of Science and Technology Ikere", shortName: "BOUSTI", type: "State", state: "Ekiti", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "university-of-delta-agbor", name: "University of Delta, Agbor", shortName: "UDA", type: "State", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "delta-university-of-science-and-technology-ozoro", name: "Delta University of Science and Technology, Ozoro", shortName: "DUST", type: "State", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "dennis-osadebe-university-asaba", name: "Dennis Osadebe University, Asaba", shortName: "DOU", type: "State", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "lagos-state-university-of-education-ijanikin", name: "Lagos State University of Education, Ijanikin", shortName: "LSUE", type: "State", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "lagos-state-university-of-science-and-technology-ikorodu", name: "Lagos State University of Science and Technology Ikorodu", shortName: "LSUSTI", type: "State", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "shehu-shagari-university-of-education-sokoto", name: "Shehu Shagari University of Education, Sokoto", shortName: "SSUE", type: "State", state: "Sokoto", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "state-university-of-medical-and-applied-sciences-igbo-eno-enugu", name: "State University of Medical and Applied Sciences, Igbo-Eno, Enugu", shortName: "SUMAS", type: "State", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "university-of-ilesa", name: "University of Ilesa", shortName: "University of Ilesa", type: "State", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "emanuel-alayande-university-of-education-oyo", name: "Emanuel Alayande University of Education Oyo", shortName: "EAUEO", type: "State", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "kogi-state-university-kabba", name: "Kogi State University, Kabba", shortName: "KSUK", type: "State", state: "Kogi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "abdulkadir-kure-university-minna", name: "AbdulKadir Kure University, Minna", shortName: "AKU", type: "State", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "kwara-state-university-of-education-ilorin", name: "Kwara State University of Education, Ilorin", shortName: "KSUE", type: "State", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "abdulsalam-abubakar-university-of-agriculture-and-climate-action-mokwa", name: "Abdulsalam Abubakar University of Agriculture and Climate Action, Mokwa", shortName: "AAUACA", type: "State", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "ebonyi-state-university-of-ict-science-and-technology-oferekpe", name: "Ebonyi State University of ICT, Science and Technology, Oferekpe", shortName: "ESUI", type: "State", state: "Ebonyi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "cross-river-university-of-education-and-entrepeneurship-akampa", name: "Cross River University of Education and Entrepeneurship, Akampa", shortName: "CRUEE", type: "State", state: "Cross River", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "benue-state-university-of-agriculture-science-and-technology-ihugh", name: "Benue State University of Agriculture Science and Technology, Ihugh", shortName: "BSUAST", type: "State", state: "Benue", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "university-of-aeronautics-and-aerospace-engineering-ezza", name: "University of Aeronautics and Aerospace Engineering Ezza", shortName: "UAAEE", type: "State", state: "Ebonyi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "university-of-innovation-science-and-technology-omuma", name: "University of Innovation, Science and Technology, Omuma", shortName: "UIST", type: "State", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "taraba-state-university-of-tropical-agriculture-science-technology-and-climate-action-gembu", name: "Taraba State University of Tropical Agriculture, Science, Technology and Climate Action, Gembu", shortName: "TSUTA", type: "State", state: "Taraba", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "jigawa-state-university-of-medical-and-allied-health-sciences-majia", name: "Jigawa State University of Medical and Allied Health Sciences, Majia", shortName: "JSUMAHS", type: "State", state: "Jigawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },

  // ── Private (NUC append) ──
  { id: "igbinedion-university-okada", name: "Igbinedion University Okada", shortName: "IUO", type: "Private", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "madonna-university-okija", name: "Madonna University, Okija", shortName: "MUO", type: "Private", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "benson-idahosa-university-benin-city", name: "Benson Idahosa University, Benin City", shortName: "BIU", type: "Private", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "american-university-of-nigeria-yola", name: "American University of Nigeria, Yola", shortName: "AUN", type: "Private", state: "Adamawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "ajayi-crowther-university-ibadan", name: "Ajayi Crowther University, Ibadan", shortName: "ACU", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "al-hikmah-university-ilorin", name: "Al-Hikmah University, Ilorin", shortName: "AHU", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "al-qalam-university-katsina", name: "Al-Qalam University, Katsina", shortName: "AQU", type: "Private", state: "Katsina", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "bells-university-of-technology-otta", name: "Bells University of Technology, Otta", shortName: "BUT", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "bingham-university-new-karu", name: "Bingham University, New Karu", shortName: "BUNK", type: "Private", state: "Nasarawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "caritas-university-enugu", name: "Caritas University, Enugu", shortName: "CUE", type: "Private", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "crawford-university-igbesa", name: "Crawford University Igbesa", shortName: "CUI", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "crescent-university", name: "Crescent University", shortName: "CU", type: "Private", state: "Nigeria", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "kwararafa-university-wukari", name: "Kwararafa University, Wukari", shortName: "KUW", type: "Private", state: "Taraba", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "novena-university-ogume", name: "Novena University, Ogume", shortName: "NUO", type: "Private", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "renaissance-university-enugu", name: "Renaissance University, Enugu", shortName: "RUE", type: "Private", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "university-of-mkar-mkar", name: "University of Mkar, Mkar", shortName: "UMM", type: "Private", state: "Benue", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "joseph-ayo-babalola-university-ikeji-arakeji", name: "Joseph Ayo Babalola University, Ikeji-Arakeji", shortName: "JABU", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "achievers-university-owo", name: "Achievers University, Owo", shortName: "AUO", type: "Private", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "fountain-university-oshogbo", name: "Fountain University, Oshogbo", shortName: "FUO", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "african-university-of-science-and-technology-abuja", name: "African University of Science and Technology, Abuja", shortName: "AUST", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "obong-university-obong-ntak", name: "Obong University, Obong Ntak", shortName: "OUON", type: "Private", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "salem-university-lokoja", name: "Salem University, Lokoja", shortName: "SUL", type: "Private", state: "Kogi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "tansian-university-umunya", name: "Tansian University, Umunya", shortName: "TUU", type: "Private", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "veritas-university-abuja", name: "Veritas University, Abuja", shortName: "VUA", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 170, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "wesley-university-ondo", name: "Wesley University Ondo", shortName: "WUO", type: "Private", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "western-delta-university-oghara", name: "Western Delta University, Oghara", shortName: "WDU", type: "Private", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "godfrey-okoye-university-ugwuomu-nike", name: "Godfrey Okoye University, Ugwuomu-Nike", shortName: "GOU", type: "Private", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "nile-university-of-nigeria-abuja", name: "Nile University of Nigeria, Abuja", shortName: "NUN", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "oduduwa-university-ipetumodu", name: "Oduduwa University, Ipetumodu", shortName: "OUI", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "paul-university-awka", name: "Paul University, Awka", shortName: "PUA", type: "Private", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "rhema-university-obeama-asa", name: "Rhema University, Obeama-Asa", shortName: "RUOA", type: "Private", state: "Rivers", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "wellspring-university-evbuobanosa", name: "Wellspring University, Evbuobanosa", shortName: "WUE", type: "Private", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "adeleke-university-ede", name: "Adeleke University, Ede", shortName: "AUE", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "baze-university", name: "Baze University", shortName: "BU", type: "Private", state: "Nigeria", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "landmark-university-omu-aran", name: "Landmark University, Omu-Aran", shortName: "LUOA", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "glorious-vision-university-ogwa", name: "Glorious Vision University, Ogwa", shortName: "GVU", type: "Private", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "elizade-university-ilara-mokin", name: "Elizade University, Ilara-Mokin", shortName: "EUIM", type: "Private", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "evangel-university-akaeze", name: "Evangel University, Akaeze", shortName: "EUA", type: "Private", state: "Ebonyi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "gregory-university-uturu", name: "Gregory University, Uturu", shortName: "GUU", type: "Private", state: "Abia", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "mcpherson-university-seriki-sotayo-ajebo", name: "Mcpherson University, Seriki Sotayo, Ajebo", shortName: "MUSS", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "southwestern-university-oku-owa", name: "Southwestern University, Oku Owa", shortName: "SUOO", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "augustine-university", name: "Augustine University", shortName: "AU", type: "Private", state: "Nigeria", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "chrisland-university", name: "Chrisland University", shortName: "Chrisland University", type: "Private", state: "Nigeria", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "edwin-clark-university-kaigbodo", name: "Edwin Clark University, Kaigbodo", shortName: "ECU", type: "Private", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "hallmark-university-ijebi-itele-ogun", name: "Hallmark University, Ijebi Itele, Ogun", shortName: "HUII", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "hezekiah-university-umudi", name: "Hezekiah University, Umudi", shortName: "HUU", type: "Private", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "kings-university-ode-omu", name: "Kings University, Ode Omu", shortName: "KUOO", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "micheal-and-cecilia-ibru-university", name: "Micheal & Cecilia Ibru University", shortName: "MCIU", type: "Private", state: "Nigeria", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "mountain-top-university", name: "Mountain Top University", shortName: "MTU", type: "Private", state: "Nigeria", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "ritman-university-ikot-ekpene-akwa-ibom", name: "Ritman University, Ikot Ekpene, Akwa Ibom", shortName: "RUIE", type: "Private", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "summit-university-offa", name: "Summit University, Offa", shortName: "SUO", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "christopher-university-mowe", name: "Christopher University Mowe", shortName: "CUM", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "kola-daisi-university-ibadan", name: "Kola Daisi University Ibadan", shortName: "KDUI", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "anchor-university-ayobo-lagos-state", name: "Anchor University Ayobo", shortName: "AUALS", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "dominican-university-ibadan-oyo-state", name: "Dominican University Ibadan", shortName: "DUIOS", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "legacy-university-okija", name: "Legacy University, Okija", shortName: "LUO", type: "Private", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "arthur-javis-university-akpoyubo-cross-river-state", name: "Arthur Javis University Akpoyubo", shortName: "AJUACRS", type: "Private", state: "Cross River", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "ojaja-university-eiyenkorin", name: "Ojaja University Eiyenkorin", shortName: "OUE", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "coal-city-university-enugu-state", name: "Coal City University Enugu", shortName: "CCUES", type: "Private", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "clifford-university-owerrinta-abia-state", name: "Clifford University Owerrinta", shortName: "CUOAS", type: "Private", state: "Abia", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "spiritan-university-nneochi", name: "Spiritan University, Nneochi", shortName: "SUN", type: "Private", state: "Abia", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "precious-cornerstone-university-oyo", name: "Precious Cornerstone University, Oyo", shortName: "PCU", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "pamo-university-of-medical-sciences-portharcourt", name: "PAMO University of Medical Sciences, Portharcourt", shortName: "PUMS", type: "Private", state: "Rivers", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 180, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "atiba-university-oyo", name: "Atiba University Oyo", shortName: "Atiba University Oyo", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "eko-university-of-medical-and-health-sciences-ijanikin-lagos", name: "Eko University of Medical and Health Sciences Ijanikin, Lagos", shortName: "EUMHSI", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "skyline-university-kano", name: "Skyline University, Kano", shortName: "SUK", type: "Private", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "greenfield-university-kaduna", name: "Greenfield University, Kaduna", shortName: "GUK", type: "Private", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "dominion-university-ibadan", name: "Dominion University Ibadan", shortName: "DUI", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "trinity-university-ogun-state", name: "Trinity University", shortName: "TUOS", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "westland-university-iwo", name: "Westland University Iwo", shortName: "WUI", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: 160, cutoffStatus: "sourced", cutoffSource: { label: "JAMB minimum score submitted by institution", url: "https://www.jamb.gov.ng/pdfs/2020minimum_cut_off_submitted_by_insts.pdf", year: 2020 }, formulaAssumed: true },
  { id: "topfaith-university-mkpatak", name: "Topfaith University, Mkpatak", shortName: "TUM", type: "Private", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "thomas-adewumi-university-oko-irese", name: "Thomas Adewumi University, Oko-Irese", shortName: "TAU", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "maranatha-university-lagos", name: "Maranatha University, Lagos", shortName: "MUL", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "ave-maria-university-piyanko", name: "Ave Maria University, Piyanko", shortName: "AMU", type: "Private", state: "Nasarawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "al-istiqama-university-sumaila", name: "Al-Istiqama University, Sumaila", shortName: "AIU", type: "Private", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "mudiame-university-irrua", name: "Mudiame University, Irrua", shortName: "MUI", type: "Private", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "havilla-university-nde-ikom", name: "Havilla University, Nde-Ikom", shortName: "HUNI", type: "Private", state: "Cross River", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "claretian-university-of-nigeria-nekede", name: "Claretian University of Nigeria, Nekede", shortName: "CUN", type: "Private", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "karl-kumm-university-vom", name: "Karl-Kumm University, Vom", shortName: "KKU", type: "Private", state: "Plateau", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "james-hope-university-lagos", name: "James Hope University, Lagos", shortName: "JHU", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "maryam-abacha-american-university-of-nigeria", name: "Maryam Abacha American University of Nigeria", shortName: "MAAUN", type: "Private", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "capital-city-university", name: "Capital City University", shortName: "CCU", type: "Private", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "ahman-pategi-university", name: "Ahman Pategi University", shortName: "APU", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "university-of-offa", name: "University of Offa", shortName: "UO", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "mewar-international-university-masaka", name: "Mewar International University, Masaka", shortName: "MIU", type: "Private", state: "Nasarawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "edusoko-university-bida", name: "Edusoko University, Bida", shortName: "EUB", type: "Private", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "philomath-university-kuje-abuja", name: "Philomath University, Kuje, Abuja", shortName: "PUKA", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "anan-university-kwall", name: "Anan University, Kwall", shortName: "AUK", type: "Private", state: "Plateau", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "north-eastern-university-gombe", name: "North Eastern University, Gombe", shortName: "NEU", type: "Private", state: "Gombe", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "al-ansar-university-maiduguri-borno", name: "Al-Ansar University, Maiduguri, Borno", shortName: "AAUMB", type: "Private", state: "Borno", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "margaret-lawrence-university-umunede", name: "Margaret Lawrence University, Umunede", shortName: "MLU", type: "Private", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "khalifa-isiyaku-rabiu-university-kano", name: "Khalifa Isiyaku Rabiu University, Kano", shortName: "KIRU", type: "Private", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "sports-university-idumuje-ugboko", name: "Sports University, Idumuje, Ugboko", shortName: "SUIU", type: "Private", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "baba-ahmed-university", name: "Baba Ahmed University", shortName: "BAU", type: "Private", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "saisa-university-of-medical-sciences-and-technology", name: "Saisa University of Medical Sciences and Technology", shortName: "SUMST", type: "Private", state: "Sokoto", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "nigerian-british-university-asa", name: "Nigerian British University, Asa", shortName: "NBU", type: "Private", state: "Abia", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "peter-university-achina-onneh", name: "Peter University, Achina-Onneh", shortName: "PUAO", type: "Private", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "newgate-university-minna", name: "Newgate University, MInna", shortName: "NUM", type: "Private", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "european-university-of-nigeria-duboyi-fct", name: "European University of Nigeria, Duboyi, FCT", shortName: "EUN", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "northwest-university-sokoto-state", name: "NorthWest University Sokoto", shortName: "NUSS", type: "Private", state: "Sokoto", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "rayhaan-university-kebbi", name: "Rayhaan University, Kebbi", shortName: "RUK", type: "Private", state: "Kebbi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "muhammad-kamalud-university-kwara", name: "Muhammad Kamalud University Kwara", shortName: "MKUK", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "sam-maris-university-ondo", name: "Sam Maris University, Ondo", shortName: "SMU", type: "Private", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "aletheia-university-ago-iwoye", name: "Aletheia University, Ago-Iwoye", shortName: "AUAI", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "lux-mundi-university-umuahia", name: "Lux Mundi University Umuahia", shortName: "LMUU", type: "Private", state: "Abia", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "maduka-university-ekwegbe", name: "Maduka University, Ekwegbe", shortName: "MUE", type: "Private", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "peaceland-university", name: "PeaceLand University", shortName: "PU", type: "Private", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "amadeus-university-amizi", name: "Amadeus University, Amizi", shortName: "AUA", type: "Private", state: "Abia", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "vision-university-ikogbo", name: "Vision University, Ikogbo", shortName: "VUI", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "azman-university", name: "Azman University", shortName: "Azman University", type: "Private", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "huda-university-gusau-zamafara-state", name: "Huda University, Gusau", shortName: "HUGZ", type: "Private", state: "Zamfara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "franco-british-international-university", name: "Franco British International University", shortName: "FBIU", type: "Private", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "canadian-university-of-nigeria-abuja", name: "Canadian University of Nigeria, Abuja", shortName: "CUNA", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "gerar-university-of-medical-science-imope-ijebu", name: "Gerar University of Medical Science Imope Ijebu", shortName: "GUMSII", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "british-canadian-university-obufu", name: "British Canadian University, Obufu", shortName: "BCU", type: "Private", state: "Cross River", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "hensard-university-toru-orua-sagbama", name: "Hensard University, Toru-Orua, Sagbama", shortName: "HUTO", type: "Private", state: "Bayelsa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "amaj-university-kwali-abuja", name: "Amaj University, Kwali, Abuja", shortName: "AUKA", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "phoenix-university-agwada", name: "Phoenix University, Agwada", shortName: "Phoenix University, Agwada", type: "Private", state: "Nasarawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "wigwe-university-isiokpo", name: "Wigwe University, Isiokpo", shortName: "Wigwe University, Isiokpo", type: "Private", state: "Rivers", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "hillside-university-of-science-and-technology-okemisi", name: "Hillside University of Science and Technology, Okemisi", shortName: "HUST", type: "Private", state: "Ekiti", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "university-on-the-niger-umunya", name: "University on the Niger, Umunya", shortName: "UON", type: "Private", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "elrazi-medical-university-yargaya-university", name: "Elrazi Medical University Yargaya University", shortName: "EMUYU", type: "Private", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "venite-university-iloro-ekiti", name: "Venite University, Iloro-Ekiti", shortName: "VUIE", type: "Private", state: "Ekiti", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "shanahan-university-onitsha", name: "Shanahan University Onitsha", shortName: "Shanahan University Onitsha", type: "Private", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "the-duke-medical-university-calabar", name: "The Duke Medical University, Calabar", shortName: "DMU", type: "Private", state: "Cross River", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "mercy-medical-university-iwo", name: "Mercy Medical University, Iwo", shortName: "MMU", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "cosmopolitan-university-abuja", name: "Cosmopolitan University Abuja", shortName: "CUA", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "miva-open-university-abuja-fct", name: "Miva Open University, Abuja FCT", shortName: "MOU", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "iconic-open-university", name: "Iconic Open University", shortName: "IOU", type: "Private", state: "Sokoto", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "west-midlands-open-university-ibadan", name: "West Midlands Open University, Ibadan", shortName: "WMOU", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "al-muhibbah-open-university-abuja", name: "Al-Muhibbah Open University, Abuja", shortName: "AMOU", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "el-amin-university-minna", name: "El-Amin University, Minna", shortName: "EAU", type: "Private", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "college-of-petroleum-and-energy-studies", name: "College of Petroleum and Energy Studies", shortName: "CPES", type: "Private", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "jewel-university", name: "Jewel University", shortName: "JU", type: "Private", state: "Gombe", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "prime-university-kuje-fct-abuja", name: "Prime University, Kuje, FCT Abuja", shortName: "PUKF", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "nigerian-university-of-technology-and-management-apapa", name: "Nigerian University of Technology and Management, Apapa", shortName: "NUTM", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "al-bayan-university-ankpa", name: "Al-Bayan University, Ankpa", shortName: "ABUA", type: "Private", state: "Kogi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "lighthouse-university-evbobanosa", name: "Lighthouse University, Evbobanosa", shortName: "LUE", type: "Private", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "african-university-of-economics-fct-abuja", name: "African University of Economics, FCT, Abuja", shortName: "AUEFA", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "new-city-university-ayetoro", name: "New City University, Ayetoro", shortName: "NCU", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "university-of-fortune-igbotako", name: "University of Fortune, Igbotako", shortName: "UFI", type: "Private", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "eranova-university-abuja", name: "Eranova University, Abuja", shortName: "Eranova University, Abuja", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "minaret-university-ikirun", name: "Minaret University, Ikirun", shortName: "Minaret University, Ikirun", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "abdulrasaq-abubakar-toyin-university-oke-ogba-ganmo-ilorin", name: "Abdulrasaq Abubakar Toyin University, Oke-Ogba, Ganmo, Ilorin", shortName: "AATU", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "southern-atlantic-university-uyo", name: "Southern Atlantic University, Uyo", shortName: "SAU", type: "Private", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "lens-university-ilemona", name: "Lens University, Ilemona", shortName: "LUI", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "monarch-university-iyesi-ota", name: "Monarch University, Iyesi-Ota", shortName: "MUIO", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "tonie-iredia-university-of-communication-benin-city", name: "Tonie Iredia University of Communication, Benin City", shortName: "TIUC", type: "Private", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "isaac-balami-university-of-aeronautics-and-management", name: "Isaac Balami University of Aeronautics and Management", shortName: "IBUAM", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "kevin-eze-university-mgbowo", name: "Kevin Eze University, Mgbowo", shortName: "KEU", type: "Private", state: "Enugu", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "tazkiyah-university-kaduna", name: "Tazkiyah University, Kaduna", shortName: "TUK", type: "Private", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "leadership-university-abuja-fct", name: "Leadership University, Abuja, FCT", shortName: "LUAF", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "jimoh-babalola-university-ilorin", name: "Jimoh Babalola University, Ilorin", shortName: "JBU", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "bridget-university-mbaise-okirika-nweke", name: "Bridget University Mbaise, Okirika-Nweke", shortName: "BUM", type: "Private", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "greenland-university-jalingo", name: "Greenland University, Jalingo", shortName: "GUJ", type: "Private", state: "Taraba", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "jefap-university-suleja", name: "JEFAP University, Suleja", shortName: "JUS", type: "Private", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "azione-verde-university-amaigbo", name: "Azione Verde University, Amaigbo", shortName: "AVU", type: "Private", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "unique-open-university-ojo", name: "Unique Open University, Ojo", shortName: "UOU", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "american-open-university-abeokuta", name: "American Open University, Abeokuta", shortName: "AOU", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "millenium-crest-university-ikare-akoko", name: "Millenium Crest University, Ikare Akoko", shortName: "MCU", type: "Private", state: "Ondo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "abdulfattah-durojaiye-university-abeokuta", name: "Abdulfattah Durojaiye University, Abeokuta", shortName: "ADU", type: "Private", state: "Ogun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "euston-university-abakaliki", name: "Euston University, Abakaliki", shortName: "Euston University, Abakaliki", type: "Private", state: "Ebonyi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "adeche-momoh-university-igarra", name: "Adeche Momoh University, Igarra", shortName: "AMUI", type: "Private", state: "Edo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "sani-bello-university-kontagora", name: "Sani Bello University, Kontagora", shortName: "SBU", type: "Private", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "godday-erewa-university-sapele", name: "Godday Erewa University, Sapele", shortName: "GEU", type: "Private", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "owolabi-university-oke-ila-orangun", name: "Owolabi University, Oke Ila Orangun", shortName: "OUOI", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "regnum-medical-university-anthony", name: "Regnum Medical University, Anthony", shortName: "RMU", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "city-university-abuja", name: "City University Abuja", shortName: "City University Abuja", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "transatlantic-university-of-medicine-and-health-sciences-umuchukwu", name: "Transatlantic University of Medicine and Health Sciences, Umuchukwu", shortName: "TUMHS", type: "Private", state: "Anambra", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "maria-assumpta-university-owerri", name: "Maria Assumpta University Owerri", shortName: "MAUO", type: "Private", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "high-flyers-university-ikere-ekiti", name: "High Flyers University, Ikere-Ekiti", shortName: "HFU", type: "Private", state: "Ekiti", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "ummah-university-of-nigeria-abuja", name: "Ummah University of Nigeria, Abuja", shortName: "UUN", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "pearl-university-calabar-cross-river", name: "Pearl University, Calabar, Cross river", shortName: "PUCC", type: "Private", state: "Cross River", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "omega-university-kaduna", name: "Omega University Kaduna", shortName: "OUK", type: "Private", state: "Kaduna", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "crestfield-university-erin-osun", name: "Crestfield University, Erin-Osun", shortName: "CUEO", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "godswill-akpabio-university-uyo", name: "Godswill Akpabio University, Uyo", shortName: "GAU", type: "Private", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "heerey-university-aba", name: "Heerey University, Aba", shortName: "HUA", type: "Private", state: "Abia", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "muazu-university-minna", name: "Mu’azu University, Minna", shortName: "MAU", type: "Private", state: "Niger", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "alolade-oyinlola-university-okuku", name: "Alolade Oyinlola University, Okuku", shortName: "AOUO", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "emmanuel-ekot-university-eket", name: "Emmanuel Ekot University, Eket", shortName: "EEU", type: "Private", state: "Akwa Ibom", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "nancy-ann-spring-university-makurdi", name: "Nancy Ann Spring University, Makurdi", shortName: "NASU", type: "Private", state: "Benue", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "ekiti-north-university-ire-ekiti", name: "Ekiti-North University, Ire-Ekiti", shortName: "ENU", type: "Private", state: "Ekiti", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "the-rock-university-awo-omamma-oru-east", name: "The Rock University, Awo-Omamma, Oru East", shortName: "RUAO", type: "Private", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "okunland-university-isanlu", name: "Okunland University, Isanlu", shortName: "Okunland University, Isanlu", type: "Private", state: "Kogi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "american-imperial-university-of-nigeria-wasimi", name: "American Imperial University of Nigeria, Wasimi", shortName: "AIUN", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "david-maduemezia-university-asaba", name: "David Maduemezia University, Asaba", shortName: "DMUA", type: "Private", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "fortune-university-magama-gumau", name: "Fortune University, Magama Gumau", shortName: "FUMG", type: "Private", state: "Bauchi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "legend-metropolitan-university-abuja-fct", name: "Legend Metropolitan University, Abuja, FCT", shortName: "LMU", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "dolphin-maria-university-bauchi", name: "Dolphin Maria University, Bauchi", shortName: "DMUB", type: "Private", state: "Bauchi", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "agga-university-yola", name: "Agga University, Yola", shortName: "AUY", type: "Private", state: "Adamawa", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "aminu-dabo-university-of-health-sciences-kano", name: "Aminu Dabo University of Health Sciences, Kano", shortName: "ADUHS", type: "Private", state: "Kano", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "adorable-university-of-nigeria-abuja-fct", name: "Adorable University of Nigeria, Abuja, FCT", shortName: "AUNAF", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "stella-maris-university-umuechem", name: "Stella Maris University, Umuechem", shortName: "SMUU", type: "Private", state: "Rivers", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "canaanland-university-ezinihitte-mbaise", name: "Canaanland University, Ezinihitte - Mbaise", shortName: "CUEM", type: "Private", state: "Imo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "oyo-empire-university-kishi", name: "Oyo Empire University, Kishi", shortName: "OEU", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "obokun-university-ilase-ijesa", name: "Obokun University, Ilase-Ijesa", shortName: "OUII", type: "Private", state: "Osun", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "ace-open-university-ibadan", name: "ACE Open University, Ibadan", shortName: "AOUI", type: "Private", state: "Oyo", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "adin-open-university-ubulu-unor", name: "Adin Open University, Ubulu-Unor", shortName: "AOUUU", type: "Private", state: "Delta", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "bloomwoods-open-university-ibeju-lekki", name: "Bloomwoods Open University, Ibeju-Lekki", shortName: "BOU", type: "Private", state: "Lagos", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "frontier-open-university-ilorin", name: "Frontier Open University, Ilorin", shortName: "FOU", type: "Private", state: "Kwara", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  { id: "skaup-open-university-abuja-fct", name: "SKAUP Open University, Abuja, FCT", shortName: "SOU", type: "Private", state: "FCT", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published", formulaAssumed: true },
  // NUC-EXPANSION-END
];

export const getUniversity = (id: string, universities: University[] = UNIVERSITIES): University =>
  universities.find((u) => u.id === id) ?? universities[0] ?? UNIVERSITIES[0];

// ─── Base course catalogue (cutoffs are LASU-baseline estimates shifted per university, not published departmental cutoffs) ─
export type BaseCourse = {
  name: string;
  faculty: string;
  cutoff: number | null; // null = no published course cutoff on file
  combo: ("science" | "arts" | "commercial")[];
  oLevel: string;
  interests: string[];
};

export const BASE_COURSES: BaseCourse[] = [
  // Medicine & Health Sciences
  { name: "Medicine & Surgery (MBBS)", faculty: "College of Medicine", cutoff: 280, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["medicine", "science"] },
  { name: "Nursing Science", faculty: "College of Medicine", cutoff: 250, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["medicine", "science"] },
  { name: "Physiology", faculty: "College of Medicine", cutoff: 220, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["medicine", "science"] },
  { name: "Anatomy", faculty: "College of Medicine", cutoff: 220, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["medicine", "science"] },
  { name: "Public Health", faculty: "College of Medicine", cutoff: 210, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["medicine", "social"] },
  { name: "Medical Laboratory Science", faculty: "College of Medicine", cutoff: 240, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["medicine", "science"] },
  { name: "Pharmacy", faculty: "College of Medicine", cutoff: 250, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["medicine", "science"] },
  { name: "Dentistry", faculty: "College of Medicine", cutoff: 260, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["medicine", "science"] },
  // Law
  { name: "Law (LLB)", faculty: "Faculty of Law", cutoff: 250, combo: ["arts", "commercial"], oLevel: "Lit-in-Eng, Govt, any", interests: ["law", "social", "writing"] },
  // Engineering
  { name: "Computer Engineering", faculty: "Faculty of Engineering", cutoff: 230, combo: ["science"], oLevel: "Phy, Chem, Further Maths", interests: ["tech", "engineering"] },
  { name: "Electrical & Electronics Eng.", faculty: "Faculty of Engineering", cutoff: 220, combo: ["science"], oLevel: "Phy, Chem, Further Maths", interests: ["engineering", "tech"] },
  { name: "Mechanical Engineering", faculty: "Faculty of Engineering", cutoff: 220, combo: ["science"], oLevel: "Phy, Chem, Further Maths", interests: ["engineering"] },
  { name: "Civil Engineering", faculty: "Faculty of Engineering", cutoff: 220, combo: ["science"], oLevel: "Phy, Chem, Further Maths", interests: ["engineering"] },
  { name: "Chemical & Polymer Eng.", faculty: "Faculty of Engineering", cutoff: 210, combo: ["science"], oLevel: "Phy, Chem, Further Maths", interests: ["engineering", "science"] },
  // Science
  { name: "Computer Science", faculty: "Faculty of Science", cutoff: 220, combo: ["science"], oLevel: "Phy, Chem, Bio/Geo", interests: ["tech", "math"] },
  { name: "Microbiology", faculty: "Faculty of Science", cutoff: 200, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["science", "medicine"] },
  { name: "Biochemistry", faculty: "Faculty of Science", cutoff: 200, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["science", "medicine"] },
  { name: "Industrial Chemistry", faculty: "Faculty of Science", cutoff: 190, combo: ["science"], oLevel: "Chem, Phy, Bio/Maths", interests: ["science"] },
  { name: "Mathematics", faculty: "Faculty of Science", cutoff: 190, combo: ["science"], oLevel: "Phy, Chem, Further Maths", interests: ["math"] },
  { name: "Physics", faculty: "Faculty of Science", cutoff: 190, combo: ["science"], oLevel: "Phy, Chem, Further Maths", interests: ["science", "math"] },
  { name: "Botany", faculty: "Faculty of Science", cutoff: 180, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["science"] },
  { name: "Zoology & Environmental Bio.", faculty: "Faculty of Science", cutoff: 180, combo: ["science"], oLevel: "Bio, Chem, Phy", interests: ["science"] },
  // Management
  { name: "Accounting", faculty: "Faculty of Management Sci.", cutoff: 220, combo: ["commercial", "arts"], oLevel: "Economics, Maths, Comm", interests: ["business", "math"] },
  { name: "Banking & Finance", faculty: "Faculty of Management Sci.", cutoff: 210, combo: ["commercial", "arts"], oLevel: "Economics, Maths, Comm", interests: ["business", "math"] },
  { name: "Business Administration", faculty: "Faculty of Management Sci.", cutoff: 210, combo: ["commercial", "arts"], oLevel: "Economics, Maths, Comm", interests: ["business"] },
  { name: "Insurance", faculty: "Faculty of Management Sci.", cutoff: 190, combo: ["commercial", "arts"], oLevel: "Economics, Maths, Comm", interests: ["business"] },
  { name: "Industrial Relations & Personnel Mgmt", faculty: "Faculty of Management Sci.", cutoff: 190, combo: ["commercial", "arts"], oLevel: "Economics, Maths, Govt", interests: ["business", "social"] },
  // Social Sciences
  { name: "Economics", faculty: "Faculty of Social Sciences", cutoff: 220, combo: ["arts", "commercial", "science"], oLevel: "Economics, Maths, any", interests: ["business", "math", "social"] },
  { name: "Mass Communication", faculty: "Faculty of Social Sciences", cutoff: 230, combo: ["arts", "commercial"], oLevel: "Lit-in-Eng, Govt, any", interests: ["writing", "arts", "social"] },
  { name: "Political Science", faculty: "Faculty of Social Sciences", cutoff: 200, combo: ["arts", "commercial"], oLevel: "Govt, Econs, Lit", interests: ["social", "law"] },
  { name: "Sociology", faculty: "Faculty of Social Sciences", cutoff: 190, combo: ["arts", "commercial"], oLevel: "Govt, Econs, Lit", interests: ["social"] },
  { name: "Psychology", faculty: "Faculty of Social Sciences", cutoff: 200, combo: ["arts", "science"], oLevel: "Bio/Govt, Lit, any", interests: ["social", "medicine"] },
  { name: "Geography & Planning", faculty: "Faculty of Social Sciences", cutoff: 180, combo: ["arts", "science"], oLevel: "Geography, Econs, any", interests: ["social", "science"] },
  // Arts
  { name: "English Language", faculty: "Faculty of Arts", cutoff: 200, combo: ["arts"], oLevel: "Lit-in-Eng, Govt, any", interests: ["writing", "arts"] },
  { name: "History & International Studies", faculty: "Faculty of Arts", cutoff: 180, combo: ["arts"], oLevel: "Govt, Lit, any", interests: ["writing", "social"] },
  { name: "Philosophy", faculty: "Faculty of Arts", cutoff: 180, combo: ["arts"], oLevel: "Govt, Lit, any", interests: ["writing", "social"] },
  { name: "Religious Studies", faculty: "Faculty of Arts", cutoff: 180, combo: ["arts"], oLevel: "CRS/IRS, Lit, any", interests: ["writing", "social"] },
  // Education
  { name: "Education & Economics", faculty: "Faculty of Education", cutoff: 180, combo: ["arts", "commercial"], oLevel: "Economics, Maths, any", interests: ["social", "business"] },
  { name: "Education & English", faculty: "Faculty of Education", cutoff: 180, combo: ["arts"], oLevel: "Lit-in-Eng, Govt, any", interests: ["writing", "social"] },
  { name: "Education & Maths", faculty: "Faculty of Education", cutoff: 180, combo: ["science"], oLevel: "Maths, Phy, Chem", interests: ["math", "social"] },
  // Agriculture (relevant for FUNAAB etc.)
  { name: "Agriculture", faculty: "Faculty of Agriculture", cutoff: 180, combo: ["science"], oLevel: "Bio/Agric, Chem, Phy", interests: ["science"] },
  { name: "Agricultural Engineering", faculty: "Faculty of Engineering", cutoff: 200, combo: ["science"], oLevel: "Phy, Chem, Maths", interests: ["engineering", "science"] },
];

export const INTEREST_OPTIONS = [
  { id: "medicine", label: "Medicine & Health" },
  { id: "engineering", label: "Engineering" },
  { id: "tech", label: "Tech & Computing" },
  { id: "science", label: "Pure Sciences" },
  { id: "math", label: "Mathematics" },
  { id: "law", label: "Law" },
  { id: "business", label: "Business & Finance" },
  { id: "social", label: "Social Sciences" },
  { id: "arts", label: "Arts & Humanities" },
  { id: "writing", label: "Media & Writing" },
];

export const GRADE_POINTS: Record<OLevelGrade, number> = {
  A1: 6, B2: 5, B3: 4, C4: 3, C5: 2, C6: 1, D7: 0, E8: 0, F9: 0,
};

export const GRADE_OPTIONS: OLevelGrade[] = ["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"];

export const SUBJECT_COMBOS = [
  { id: "science", label: "Science" },
  { id: "arts", label: "Arts" },
  { id: "commercial", label: "Commercial" },
] as const;

const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));

const verdictFor = (chance: number): CoursePrediction["verdict"] => {
  if (chance >= 85) return "Very High";
  if (chance >= 65) return "High";
  if (chance >= 45) return "Moderate";
  if (chance >= 25) return "Low";
  return "Very Low";
};

export function predict(
  input: PredictorInput,
  universities: University[] = UNIVERSITIES,
  extraCourses: BaseCourse[] = [],
): PredictorResult {
  const uni = getUniversity(input.universityId, universities);
  const courses = [...BASE_COURSES, ...extraCourses];
  const jambPercent = (input.jambScore / 400) * 100;
  const oLevelPoints = input.oLevelGrades.reduce((s, g) => s + GRADE_POINTS[g], 0);
  const oLevelPercent = (oLevelPoints / 30) * 100;

  const aggregateScore = clamp(
    jambPercent * (uni.formula.jamb / 100) +
      input.postUtmeScore * (uni.formula.postUtme / 100) +
      oLevelPercent * (uni.formula.oLevel / 100),
  );

  const indigeneBonus = input.isIndigene ? uni.indigeneBonus : 0;

  const breakdown: ScoreBreakdownItem[] = [
    {
      label: "JAMB UTME",
      value: Math.round(jambPercent * (uni.formula.jamb / 100) * 10) / 10,
      weight: uni.formula.jamb,
      detail: `${input.jambScore}/400 → ${jambPercent.toFixed(1)}% × ${uni.formula.jamb}% weight`,
    },
    {
      label: "Post-UTME / Screening",
      value: Math.round(input.postUtmeScore * (uni.formula.postUtme / 100) * 10) / 10,
      weight: uni.formula.postUtme,
      detail: `${input.postUtmeScore}/100 × ${uni.formula.postUtme}% weight`,
    },
    {
      label: "O'Level (WAEC/NECO)",
      value: Math.round(oLevelPercent * (uni.formula.oLevel / 100) * 10) / 10,
      weight: uni.formula.oLevel,
      detail:
        uni.formula.oLevel > 0
          ? `${oLevelPoints}/30 grade points × ${uni.formula.oLevel}% weight`
          : `Not in aggregate at ${uni.shortName} — used for eligibility only`,
    },
    {
      label: `${uni.state} indigene bonus`,
      value: indigeneBonus,
      weight: uni.indigeneBonus,
      detail: input.isIndigene
        ? uni.indigeneBonus > 0
          ? `Indigene cutoffs at ${uni.shortName} are typically ~${uni.indigeneBonus} marks lower`
          : `${uni.shortName} (${uni.type}) does not apply an indigene bonus`
        : "Non-indigene — standard cutoffs apply",
    },
  ];

  const scored = courses.map((c) => {
    const comboOK = c.combo.includes(input.subjectCombo as "science" | "arts" | "commercial");
    const adjustedCutoff =
      c.cutoff === null ? null : Math.max(140, c.cutoff + uni.competitivenessMod);
    const effectiveJamb = input.jambScore + indigeneBonus;
    const marginAboveCutoff = adjustedCutoff === null ? 0 : effectiveJamb - adjustedCutoff;

    let chance = 50 + marginAboveCutoff * 1.6;
    chance += (input.postUtmeScore - 60) * 0.5;
    chance += (oLevelPoints - 18) * 1.2;
    if (!comboOK) chance -= 60;
    if (uni.generalCutoff !== null && effectiveJamb < uni.generalCutoff) chance -= 15;
    chance = clamp(chance);

    const overlap = c.interests.filter((i) => input.interests.includes(i)).length;
    const fit = clamp(40 + overlap * 25 + (overlap > 0 ? 10 : 0));

    return {
      course: c.name,
      faculty: c.faculty,
      cutoff: adjustedCutoff,
      oLevelRequired: `English + Maths + ${c.oLevel}`,
      admissionChance: Math.round(chance),
      fit: Math.round(fit),
      verdict: verdictFor(chance),
      _comboOK: comboOK,
      _combined: chance * 0.65 + fit * 0.35,
    };
  });

  const eligible = scored.filter((s) => s._comboOK).sort((a, b) => b._combined - a._combined);
  const topCourses = eligible.slice(0, 5).map(({ _comboOK, _combined, ...rest }) => rest);
  const alternativeCourses = eligible
    .slice(5, 10)
    .filter((c) => c.admissionChance >= 25)
    .map(({ _comboOK, _combined, ...rest }) => rest);

  const strengths: string[] = [];
  if (input.jambScore >= 250) strengths.push(`Strong JAMB score (${input.jambScore}) — opens most courses`);
  else if (input.jambScore >= 200) strengths.push(`Above-average JAMB score (${input.jambScore})`);
  if (oLevelPoints >= 24) strengths.push("Excellent O'Level grades (mostly A1/B2)");
  else if (oLevelPoints >= 18) strengths.push("Good O'Level grades — meets most requirements");
  if (input.postUtmeScore >= 75) strengths.push("Strong Post-UTME / screening score");
  if (input.isIndigene && uni.indigeneBonus > 0)
    strengths.push(`${uni.state} State indigene — benefits from lower cutoffs at ${uni.shortName}`);
  if (input.interests.length >= 2) strengths.push("Clear interest profile aids course matching");
  if (!strengths.length) strengths.push("Profile complete — room to strengthen each pillar");

  const weaknesses: string[] = [];
  if (uni.generalCutoff !== null && input.jambScore < uni.generalCutoff)
    weaknesses.push(
      `JAMB score (${input.jambScore}) below ${uni.shortName}'s general ${uni.generalCutoff} cutoff — consider a rewrite or another school`,
    );
  else if (uni.generalCutoff !== null && input.jambScore < uni.generalCutoff + 20)
    weaknesses.push(`JAMB score limits you to lower-demand courses at ${uni.shortName}`);
  else if (uni.generalCutoff === null && input.jambScore < 150)
    weaknesses.push(
      `No published general cutoff found for ${uni.shortName} in official sources — and JAMB (${input.jambScore}) is below the 2025 national benchmark of 150 for universities, so confirm eligibility before relying on this estimate`,
    );
  if (oLevelPoints < 15) weaknesses.push("O'Level grades are weak — sit a NECO/GCE rewrite for credits");
  if (input.postUtmeScore < 50) weaknesses.push("Post-UTME score is low — practise past questions");
  if (input.oLevelGrades.filter((g) => GRADE_POINTS[g] === 0).length > 0)
    weaknesses.push("One or more O'Level subjects failed (D7/E8/F9) — must be rewritten");
  if (!weaknesses.length) weaknesses.push("No major weaknesses — focus on Post-UTME prep");

  const recommendations: string[] = [];
  if (topCourses[0]) {
    recommendations.push(
      `Apply for ${topCourses[0].course} at ${uni.shortName} as first choice (${topCourses[0].admissionChance}% chance).`,
    );
  }
  if (topCourses[1]) {
    recommendations.push(
      `Use ${topCourses[1].course} as a strong second choice / change-of-course backup.`,
    );
  }
  if (uni.generalCutoff !== null && input.jambScore < uni.generalCutoff + 20) {
    recommendations.push(
      `Target Education or Arts faculties at ${uni.shortName} — cutoffs are near ${Math.max(160, uni.generalCutoff)}.`,
    );
  } else if (uni.generalCutoff === null && input.jambScore < 170) {
    recommendations.push(
      `No published general cutoff is on file for ${uni.shortName} — favour lower-demand courses and confirm the current minimum with JAMB/the university before applying.`,
    );
  }
  if (input.postUtmeScore < 70) {
    recommendations.push(`Do at least 10 ${uni.shortName} Post-UTME past-question sets before screening.`);
  }
  if (!input.isIndigene && uni.indigeneBonus > 0) {
    recommendations.push(
      `As a non-indigene at ${uni.shortName}, aim 15-20 marks above the published cutoff for safety.`,
    );
  }
  if (uni.notes) recommendations.push(uni.notes);
  recommendations.push(`Verify the latest ${uni.shortName} brochure — cutoffs shift yearly by 5-15 marks.`);

  return {
    universityId: uni.id,
    universityName: uni.name,
    generalCutoff: uni.generalCutoff,
    cutoffStatus: uni.cutoffStatus ?? (uni.generalCutoff === null ? "not-published" : "existing"),
    cutoffSourceYear: uni.cutoffSource?.year,
    formulaAssumed: uni.formulaAssumed ?? uni.generalCutoff === null,
    aggregateScore: Math.round(aggregateScore * 10) / 10,
    jambPercent: Math.round(jambPercent * 10) / 10,
    oLevelPoints,
    topCourses,
    alternativeCourses,
    breakdown,
    strengths,
    weaknesses,
    recommendations,
  };
}
