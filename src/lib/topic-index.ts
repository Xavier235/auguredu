// Course topic index — lets students find courses by TOPIC, not just code/title.
// e.g. typing "thermodynamics" or "contract law" finds related NUC courses.

export const TOPIC_ALIASES: Record<string, string[]> = {
  thermodynamics: ["thermodynamics", "thermodynamic", "heat", "entropy", "thermo", "internal combustion"],
  "contract law": ["law of contract", "contract law", "contract"],
  "law of contract": ["law of contract", "contract"],
  "constitutional law": ["constitutional", "constitution", "law"],
  "criminal law": ["criminal", "offences"],
  tort: ["tort", "law of torts", "negligence"],
  "tort law": ["tort", "law of torts"],
  anatomy: ["anatomy", "ana", "osteology"],
  physiology: ["physiology", "psl", "neurophysiology"],
  pharmacology: ["pharmacology", "pharmac", "drugs"],
  biochemistry: ["biochemistry", "bch", "metabolic", "enzymes"],
  microbiology: ["microbiology", "mcb", "bacteria", "micro"],
  pathology: ["pathology", "path"],
  surgery: ["surgery", "surgical"],
  paediatric: ["paediatric", "pediatric", "child"],
  pediatrics: ["paediatric", "pediatric", "child"],
  "paediatric nursing": ["paediatric", "child health"],
  obstetrics: ["obstetrics", "obgyn", "pregnancy"],
  gynecology: ["gynaecology", "gynecology", "women"],
  gynaecology: ["gynaecology", "gynecology", "women"],
  cardiology: ["cardiopulmonary", "cardiac", "cardiology", "heart"],
  neurology: ["neurological", "neurology", "nervous"],
  orthopedics: ["orthopaedic", "orthopedic", "bones", "musculoskeletal"],
  orthopaedics: ["orthopaedic", "orthopedic", "bones"],
  oncology: ["oncology", "cancer", "tumour"],
  geriatrics: ["geriatric", "elderly", "aged"],
  nursing: ["nursing", "nurse", "patient care"],
  physiotherapy: ["physiotherapy", "pht", "rehabilitation"],
  pharmacy: ["pharmacy", "pha", "dispensing", "formulation"],
  "medical lab": ["medical laboratory", "mls", "lab"],
  "computer science": ["computer science", "csc", "programming", "computing"],
  programming: ["programming", "coding", "software", "c programming", "python", "java"],
  "data structure": ["data structures", "algorithm"],
  "data structures": ["data structures", "algorithm"],
  algorithm: ["algorithm", "data structures"],
  database: ["database", "sql", "dbms"],
  "operating system": ["operating system", "os", "processes"],
  "computer network": ["computer networks", "networking", "network"],
  networks: ["networks", "networking"],
  statistics: ["statistics", "statistics", "probability", "sta"],
  probability: ["probability", "statistics"],
  mathematics: ["mathematics", "mth", "maths", "algebra", "calculus"],
  math: ["mathematics", "mth", "maths"],
  algebra: ["algebra", "linear algebra"],
  calculus: ["calculus", "differentiation", "integration"],
  physics: ["physics", "phy", "mechanics", "waves"],
  mechanics: ["mechanics", "dynamics", "statics"],
  chemistry: ["chemistry", "chm", "organic", "inorganic"],
  "organic chemistry": ["organic chemistry", "organic"],
  biology: ["biology", "bio", "botany", "zoology", "cells"],
  botany: ["botany", "plants"],
  zoology: ["zoology", "animals"],
  electronics: ["electronics", "circuits", "eee", "electrical"],
  "electrical engineering": ["electrical", "electronics", "circuits"],
  "mechanical engineering": ["mechanical", "mee", "thermodynamics"],
  "civil engineering": ["civil", "cve", "structures", "soil"],
  "chemical engineering": ["chemical engineering", "che", "process"],
  circuits: ["circuits", "electronics"],
  structures: ["structures", "structural"],
  soil: ["soil", "geotechnical"],
  accounting: ["accounting", "acc", "bookkeeping", "financial accounting"],
  finance: ["finance", "banking", "bfn", "investment"],
  "financial accounting": ["financial accounting", "accounting"],
  marketing: ["marketing", "sales", "advertising", "mac"],
  "business administration": ["business administration", "bus", "management"],
  management: ["management", "bus", "administration"],
  human: ["human resources", "hrm", "personnel"],
  "human resources": ["human resources", "hrm", "personnel"],
  entrepreneurship: ["entrepreneurship", "entrepreneur"],
  economics: ["economics", "eco", "microeconomics", "macroeconomics"],
  microeconomics: ["microeconomics", "economics"],
  macroeconomics: ["macroeconomics", "economics"],
  psychology: ["psychology", "psy", "behaviour", "mental"],
  sociology: ["sociology", "soc", "society"],
  "political science": ["political science", "pol", "government", "politics"],
  politics: ["political science", "pol", "politics"],
  philosophy: ["philosophy", "phi", "logic", "ethics"],
  logic: ["logic", "philosophy"],
  ethics: ["ethics", "philosophy", "morals"],
  communication: ["communication", "mass communication", "media"],
  "mass communication": ["mass communication", "mac", "media", "journalism"],
  journalism: ["mass communication", "journalism", "media"],
  english: ["english", "eng", "literature", "grammar"],
  literature: ["literature", "english", "literary"],
  linguistics: ["linguistics", "language", "english"],
  history: ["history", "his"],
  education: ["education", "edu", "teaching", "pedagogy"],
  teaching: ["education", "edu", "teaching"],
  agriculture: ["agriculture", "agr", "agric", "crop", "soil science"],
  "crop science": ["crop science", "agriculture", "agr"],
  "soil science": ["soil science", "agriculture", "agr"],
  architecture: ["architecture", "arc", "building design"],
  "building design": ["architecture", "building"],
  medicine: ["medicine", "mbbs", "medical", "clinical"],
  surgery2: ["surgery"],
  dentistry: ["dentistry", "dental"],
  "public health": ["public health", "epidemiology", "community"],
  epidemiology: ["epidemiology", "public health"],
  "research method": ["research method", "research methods", "methodology"],
  "research methods": ["research methods", "methodology", "research"],
  thesis: ["research", "project", "thesis"],
  writing: ["english", "communication", "writing", "technical writing"],
  entrepreneurship2: ["entrepreneurship"],
  "general studies": ["gst", "general studies", "entrepreneurship", "citizenship"],
  citizenship: ["citizenship", "gst", "national"],
  entrepreneurship1: ["gst", "entrepreneurship"],
  "first aid": ["first aid", "emergency"],
  "nuclear": ["physics", "radiation"],
};

// Topic suggestion chips for /courses UI.
export const TOPIC_SUGGESTIONS = [
  "thermodynamics",
  "contract law",
  "accounting",
  "programming",
  "anatomy",
  "physiology",
  "statistics",
  "pharmacology",
  "biochemistry",
  "economics",
  "mass communication",
  "political science",
];

function keywordsFor(q: string): string[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  const out = new Set<string>();
  // exact alias hit (including multi-word phrases)
  for (const [alias, keys] of Object.entries(TOPIC_ALIASES)) {
    if (needle === alias || needle.includes(alias)) {
      for (const k of keys) out.add(k);
    }
  }
  // word-level: split query into words, match aliases by word
  const words = needle.split(/[^a-z0-9]+/).filter(Boolean);
  for (const w of words) {
    const direct = TOPIC_ALIASES[w];
    if (direct) for (const k of direct) out.add(k);
  }
  // fallback: the query words themselves are topics
  for (const w of words) if (w.length >= 4) out.add(w);
  return [...out];
}

type CourseLike = { code?: string; title?: string; department?: string; faculty?: string; summary?: string };

/** Does this course match the query by code/title/department OR by topic? */
export function topicMatch(course: CourseLike, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = `${course.code ?? ""} ${course.title ?? ""} ${course.department ?? ""} ${course.faculty ?? ""} ${course.summary ?? ""}`.toLowerCase();
  if (hay.includes(q)) return true;
  // code/title/dept direct hits already covered; now topic expansion
  const keys = keywordsFor(q);
  if (keys.length === 0) return false;
  return keys.some((k) => hay.includes(k));
}

export function expandTopicQuery(query: string): string[] {
  return keywordsFor(query);
}
