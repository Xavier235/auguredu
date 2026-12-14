// Chat moderation for Augur: blocks 18+ (explicit sexual) text before it is
// sent, and defines the escalating chat ban for repeat offences.
//
// Strike ladder (Debola, 14 Dec 2026): 1st offence = banned from chat for a
// week; 2nd = a month; 3rd = permanently.
//
// Pure module (no server imports) so clients and tests can use it. The
// server gate that records strikes and checks pictures with Gemini vision
// lives in moderation.server.ts.
//
// False-positive care: ordinary study words stay allowed - anatomy, sexual
// reproduction, condoms/HIV prevention, "cum laude", sexual-health lessons.
// Mild profanity alone (damn, shit) is not a bannable 18+ offence.

export type ModerationCategory =
  | "minor_safety"
  | "sexual_solicitation"
  | "porn_link"
  | "explicit_text"
  | "explicit_image"
  | "image_check_unavailable";

export interface TextModerationResult {
  blocked: boolean;
  category?: ModerationCategory;
  matched?: string;
}

export interface ChatBanStatus {
  banned: boolean;
  permanent: boolean;
  bannedUntil: string | null;
  strikes: number;
}

export interface ImageVerdict {
  verdict: "explicit" | "safe" | "unknown";
  reason?: string;
}

export const SAFE_ASSISTANT_REDIRECT =
  "Let's keep this to studying - I can't help with 18+ content. Ask me about your course, assignment, or exam topic and I'll walk you through it.";

// --- Normalisation: lowercase, strip accents, undo leet --------------------
// So "p0rn", "f.u.c.k" and spaced letters cannot slip past the checks.

export function normalizeModerationText(input: string): string {
  return String(input ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/\$/g, "s")
    .replace(/@/g, "a");
}

function tokensOf(normalized: string): string[] {
  return normalized.match(/[a-z]+/g) ?? [];
}

function collapsed(word: string): string {
  return word.replace(/(.)\1+/g, "$1");
}

// Always-block words (explicit sexual slang / porn terms), matched as whole
// tokens or after collapsing repeated letters ("fuuuck" -> "fuck").
const STRONG_TOKENS = new Set([
  "porn", "porno", "pornography", "pornstar", "xxx",
  "fuck", "fucking", "fucked", "fucker", "fuckers", "motherfucker",
  "blowjob", "handjob", "cumshot", "creampie",
  "nudes", "sexting", "sext",
]);

// Sexual words that are fine in a study context, blocked outside one:
// "I want sex" blocks; "explain sexual reproduction" does not.
const CONTEXT_TOKENS = new Set([
  "sex", "sexy", "sexual", "sexually", "erotic",
  "dick", "cock", "pussy", "suck", "sucking", "horny",
  "nude", "naked",
  "masturbate", "masturbating", "masturbation", "orgasm",
]);

const PORN_DOMAINS = [
  "pornhub", "xvideos", "xnxx", "xhamster", "redtube", "youporn",
  "onlyfans", "fansly", "manyvids", "brazzers", "freeporn", "xxxvids",
];

// Study/health context that makes CONTEXT_TOKENS acceptable.
const ACADEMIC_WORDS = new Set([
  "reproduction", "reproductive", "anatomy", "anatomical", "biology",
  "biological", "physiology", "contraception", "contraceptive", "condom",
  "condoms", "hiv", "aids", "puberty", "menstrual", "menstruation",
  "pregnancy", "pregnant", "obstetrics", "gynecology", "gynaecology",
  "urology", "textbook", "diagram", "sociology", "gender",
  "explain", "define", "describe", "discuss", "lesson", "lecture",
  "class", "exam", "question", "topic", "notes", "study", "waec",
  "jamb", "neco", "syllabus", "chapter", "meaning", "difference",
  "health", "chromosome", "chromosomes",
]);

const ACADEMIC_PHRASES = [
  "sexual reproduction",
  "sex education",
  "sexual health",
  "reproductive health",
  "sexually transmitted",
  "cum laude",
  "sex organs",
  "sex chromosome",
];

const MINOR_PATTERNS: RegExp[] = [
  /\b(child|underage|under age|minor|kid|schoolgirl|school girl|schoolboy|school boy|teenage|preteen|lolita)\b[^.]{0,40}?\b(sex|sexual|nude|naked|porn|fuck|pornography)\b/,
  /\b(sex|sexual|nude|naked|porn)\b[^.]{0,40}?\b(child|underage|minor|kid|teen|schoolgirl|school girl|schoolboy|school boy)\b/,
  /\bchild\s*porn\b/,
];

const SOLICITATION_PATTERNS: RegExp[] = [
  /\bsend\b[^.]{0,40}?\b(nude|naked|nudes)\b/,
  /\b(nude|naked|nudes)\s+(pic|pics|photo|photos|picture|pictures|video|videos|snaps?)\b/,
  /\b(want|wanna|need|needs|let's|lets|looking for)\b[^.]{0,24}?\b(sex|fuck)\b/,
  /\bsext\b/,
  /\b(pay|price|paid|book|hire)\b[^.]{0,24}?\bescort\b/,
];

const GRAPHIC_PHRASES = [
  "sex tape",
  "suck my",
  "eat my pussy",
  "jerk off",
  "cum shot",
  "cumshot",
];

function hasAcademicContext(normalized: string, tokenSet: Set<string>): boolean {
  if (ACADEMIC_PHRASES.some((p) => normalized.includes(p))) return true;
  if (/\bsex\s*[:\-]/.test(normalized)) return true; // form field: "sex: male"
  for (const w of ACADEMIC_WORDS) {
    if (tokenSet.has(w)) return true;
  }
  return false;
}

function firstMatch(text: string, patterns: RegExp[]): string | undefined {
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[0];
  }
  return undefined;
}

/**
 * Check chat text for 18+ explicit sexual content.
 * Returns { blocked: false } for clean/study text, otherwise the category.
 */
export function checkTextModeration(text: string | null | undefined): TextModerationResult {
  const raw = String(text ?? "");
  if (!raw.trim()) return { blocked: false };

  const normalized = normalizeModerationText(raw);
  const tokens = tokensOf(normalized);
  const tokenSet = new Set<string>();
  for (const t of tokens) {
    tokenSet.add(t);
    tokenSet.add(collapsed(t));
  }
  const academic = hasAcademicContext(normalized, tokenSet);

  // 1) Minor-safety content blocks in every context, no exceptions.
  const minorHit = firstMatch(normalized, MINOR_PATTERNS);
  if (minorHit) return { blocked: true, category: "minor_safety", matched: minorHit };

  // 2) Sexting / nude solicitation and paid-sex solicitation.
  const solicitHit = firstMatch(normalized, SOLICITATION_PATTERNS);
  if (solicitHit) return { blocked: true, category: "sexual_solicitation", matched: solicitHit };

  // 3) Graphic phrases block even in a study sentence.
  for (const phrase of GRAPHIC_PHRASES) {
    if (normalized.includes(phrase)) {
      return { blocked: true, category: "explicit_text", matched: phrase };
    }
  }

  // 4) Porn sites/domains and porn-link wording.
  for (const domain of PORN_DOMAINS) {
    if (tokenSet.has(domain) || normalized.includes(domain)) {
      return { blocked: true, category: "porn_link", matched: domain };
    }
  }
  if (/\b(free\s+porn|porn\s+(video|videos|site|sites|pic|pics|photo|photos))\b/.test(normalized)) {
    return { blocked: true, category: "porn_link", matched: "porn link" };
  }

  // 5) Always-block explicit tokens (whole word, leet- and repeat-proof).
  for (const word of STRONG_TOKENS) {
    if (tokenSet.has(word)) {
      return {
        blocked: true,
        category: word === "xxx" ? "porn_link" : "explicit_text",
        matched: word,
      };
    }
  }

  // 6) Evasion inside one blob: "p0rn", "f.u.c.k", "fuuuck", "n u d e s".
  //    Compacted letters only (digits already leet-normalised away).
  const compact = normalized.replace(/[^a-z]/g, "");
  const compactStrong = ["porn", "fuck", "blowjob", "handjob", "sexting", "porno", "motherfucker"];
  for (const word of compactStrong) {
    if (compact.includes(word)) {
      return { blocked: true, category: "explicit_text", matched: word };
    }
  }
  if (!academic && (compact.includes("nudes") || compact.includes("nude") || compact.includes("naked"))) {
    return { blocked: true, category: "explicit_text", matched: "nude" };
  }

  // 7) Context sexual words: allowed in study/health talk, blocked as chat.
  if (!academic) {
    for (const word of CONTEXT_TOKENS) {
      if (tokenSet.has(word)) {
        return { blocked: true, category: "explicit_text", matched: word };
      }
    }
    // Spaced-out letters: "s e x", "s.e.x", "s-e-x".
    if (/\bs[^a-z0-9]{0,3}e[^a-z0-9]{0,3}x(?![a-z])/.test(normalized)) {
      return { blocked: true, category: "explicit_text", matched: "sex" };
    }
  }

  return { blocked: false };
}

/** Convenience for clients: true when the text would be blocked server-side. */
export function isTextBlockedByModeration(text: string | null | undefined): boolean {
  try {
    return checkTextModeration(text).blocked;
  } catch {
    return false;
  }
}

// --- Ban ladder --------------------------------------------------------------

export interface BanTier {
  strike: number;
  permanent: boolean;
  days: number | null;
  label: string;
}

/** 1st offence: a week. 2nd: a month. 3rd and beyond: permanent. */
export function banTierForStrike(strikeNumber: number): BanTier {
  const n = Math.max(1, Math.floor(strikeNumber) || 1);
  if (n === 1) return { strike: 1, permanent: false, days: 7, label: "a week" };
  if (n === 2) return { strike: 2, permanent: false, days: 30, label: "a month" };
  return { strike: 3, permanent: true, days: null, label: "permanently" };
}

/** ISO end of the ban for a strike, or null when permanent. */
export function banUntilForStrike(strikeNumber: number, from: Date = new Date()): string | null {
  const tier = banTierForStrike(strikeNumber);
  if (tier.permanent || tier.days == null) return null;
  return new Date(from.getTime() + tier.days * 24 * 60 * 60 * 1000).toISOString();
}

function formatBanDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Message shown when a send is blocked and a strike is recorded. */
export function violationMessage(
  category: ModerationCategory | undefined,
  strikeNumber: number,
): string {
  const tier = banTierForStrike(strikeNumber);
  const shown = tier.strike;
  const what =
    category === "explicit_image"
      ? "That picture"
      : category === "porn_link"
        ? "That link"
        : "That message";
  const banLine = tier.permanent
    ? "you are now banned from chat permanently"
    : `you are banned from chat for ${tier.label}`;
  const nextLine =
    tier.strike === 1
      ? "One more offence means a month-long chat ban. A third offence means a permanent chat ban."
      : tier.strike === 2
        ? "One more offence means a permanent chat ban."
        : "Chat access is permanently removed.";
  return `Blocked - 18+ sexual content is not allowed in Augur chat. ${what} was not sent. Strike ${shown} of 3: ${banLine}. ${nextLine}`;
}

/** Message shown while a chat ban is active. */
export function bannedNowMessage(status: ChatBanStatus): string {
  if (status.permanent) {
    return "You are permanently banned from Augur chat after repeated 18+ offences.";
  }
  const when = formatBanDate(status.bannedUntil);
  return `You are banned from chat${when ? ` until ${when}` : ""} after an 18+ offence. Please keep chats clean and study-focused.`;
}

/** Banner text for banned users, or null when the user may chat. */
export function chatBanBannerText(
  status: ChatBanStatus | null | undefined,
): string | null {
  if (!status || !status.banned) return null;
  return bannedNowMessage(status);
}

// --- Picture verdict parsing ---------------------------------------------------

/**
 * Parse the image classifier reply. Accepts strict JSON such as
 * {"verdict":"explicit"} / {"explicit":true,"reason":"..."} and falls back
 * to reading the words explicit/safe in plain text. Anything unclear is
 * "unknown" so the caller can fail closed without striking the user.
 */
export function parseImageVerdict(raw: string | null | undefined): ImageVerdict {
  const text = String(raw ?? "").trim();
  if (!text) return { verdict: "unknown" };

  const jsonMatch = text.match(/\{[\s\S]*?\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      const reason =
        typeof parsed.reason === "string"
          ? parsed.reason
          : typeof parsed.category === "string"
            ? parsed.category
            : undefined;
      if (typeof parsed.explicit === "boolean") {
        return { verdict: parsed.explicit ? "explicit" : "safe", reason };
      }
      const verdict = String(parsed.verdict ?? parsed.label ?? parsed.result ?? "").toLowerCase();
      if (verdict.includes("explicit") || verdict.includes("porn") || verdict.includes("unsafe")) {
        return { verdict: "explicit", reason };
      }
      if (verdict.includes("safe") || verdict.includes("allowed") || verdict.includes("clean")) {
        return { verdict: "safe", reason };
      }
      if (verdict.includes("unknown") || verdict.includes("unclear")) {
        return { verdict: "unknown", reason };
      }
    } catch {
      // fall through to the word check below
    }
  }

  const lower = text.toLowerCase();
  if (/\b(not|non)[-\s]?explicit\b/.test(lower)) return { verdict: "safe" };
  if (/\bexplicit\b/.test(lower) || /\bpornograph/.test(lower)) return { verdict: "explicit" };
  if (/\bsafe\b/.test(lower) || /\ballowed\b/.test(lower)) return { verdict: "safe" };
  return { verdict: "unknown" };
}
