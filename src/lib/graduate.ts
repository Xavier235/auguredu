import { LIBRARY_INDEX, type LibraryEntry } from "@/lib/library-catalogue";

export type CitationFormat = "ieee" | "apa";

const STOP = new Set([
  "the","and","for","with","from","that","this","your","are","was","were","have","has","had","but","not","all","any","can","should","would","could","about","into","over","under","between","while","when","where","which","their","them","then","than","also","more","such","only","because","does","doesn","did","being","been","very","just","like","how","what","why","who","whom","our","yours","ours","its","it","is","by","on","at","to","of","a","an","in","or","be","am","do","we","you","he","she","they","i","me","my","mine","this","that","there","here","will","would","may","might","must","shall","ought","chapter","thesis","course","paper","topic","research","seminar","graduate","programme"
]);

export function extractCourseCodes(text: string): string[] {
  const codes: string[] = [];
  const re = /\b([A-Z]{2,4})\s?(\d{3})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text.toUpperCase())) !== null) {
    codes.push(`${m[1]} ${m[2]}`);
  }
  return [...new Set(codes)];
}

export function keywordsFromText(text: string): string[] {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const w of words) {
    if (w.length < 4) continue;
    if (STOP.has(w)) continue;
    if (/^\d+$/.test(w)) continue;
    if (seen.has(w)) continue;
    seen.add(w);
    out.push(w);
  }
  return out.slice(0, 40);
}

/** Match library entries from draft text. Real entries only. */
export function matchLibraryForText(text: string, limit = 5): Array<{ entry: LibraryEntry; score: number; why: string[] }> {
  const codes = extractCourseCodes(text);
  const normCodes = codes.map((c) => c.replace(/\s+/g, "").toUpperCase());
  const keywords = keywordsFromText(text);
  const lower = text.toLowerCase();
  const scored: Array<{ entry: LibraryEntry; score: number; why: string[] }> = [];

  for (const e of LIBRARY_INDEX) {
    let score = 0;
    const why: string[] = [];
    const normCode = e.code.replace(/\s+/g, "").toUpperCase();
    if (normCodes.includes(normCode)) {
      score += 10;
      why.push(`course code ${e.code} mentioned`);
    }
    const hayTitle = e.title.toLowerCase();
    const hayDept = e.department.toLowerCase();
    const hayAll = `${e.code.toLowerCase()} ${hayTitle} ${hayDept} ${e.faculty.toLowerCase()}`;
    for (const k of keywords) {
      if (hayTitle.includes(k)) { score += 3; if (why.length < 3) why.push(`title: ${k}`); }
      else if (hayAll.includes(k)) { score += 1; if (why.length < 3) why.push(`topic: ${k}`); }
    }
    if (lower.includes(hayDept) && hayDept.length > 3) { score += 2; why.push(`department ${e.department}`); }
    if (e.curated) score += 0.5; // prefer hand-written notes, but never fake
    if (score > 0) scored.push({ entry: e, score, why: why.slice(0, 3) });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function formatIEEE(e: LibraryEntry): string {
  return `[${e.code}] Augur Library. "${e.title}." ${e.department}, ${e.faculty}, ${e.level} level. AugurEdu Course Notes. /library/${e.id}`;
}
export function formatAPA(e: LibraryEntry): string {
  return `Augur Library (${e.level} level). ${e.code}: ${e.title}. ${e.department}, ${e.faculty}. AugurEdu Course Notes. https://auguredu-lrb4.vercel.app/library/${e.id}`;
}
export function formatCitation(e: LibraryEntry, fmt: CitationFormat): string {
  return fmt === "ieee" ? formatIEEE(e) : formatAPA(e);
}

// ---------------- Code complexity checker (offline static analysis) ----------------
export type CodeLineFinding = { line: number; code: string; issues: string[]; suggestion: string };
export type ComplexityResult = {
  overall: string;
  time: string;
  space: string;
  lines: CodeLineFinding[];
  flags: string[];
};

function indentOf(line: string): number { const m = line.match(/^(\s*)/); return m ? m[1].length : 0; }

export function analyzeComplexity(code: string): ComplexityResult {
  const rawLines = code.split("\n");
  const lines: CodeLineFinding[] = [];
  const flags: string[] = [];
  let loopCount = 0;
  let nested = false;
  let recursive = false;
  let sorts = false;
  let hasRecursionBase = false;
  const funcs = new Map<string, number>();
  for (const line of rawLines) {
    const fm = line.match(/(?:function\s+(\w+)|def\s+(\w+)|(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\(|(\w+)\s*\([^)]*\)\s*\{)/);
    if (fm) { const name = fm[1] || fm[2] || fm[3] || fm[4]; if (name && !["if","for","while","switch","catch","return"].includes(name)) funcs.set(name, funcs.get(name) ?? 0); }
  }
  // recursion detection
  for (const [fn] of funcs) {
    const re = new RegExp(`\\b${fn}\\s*\\(`);
    let count = 0;
    for (const line of rawLines) { if (re.test(line)) count++; }
    if (count >= 2) recursive = true;
    if (/(if|switch|case|return|base)/i.test(code.slice(0, 4000)) && count >= 2) hasRecursionBase = true;
  }
  let loopDepthCounts = 0;
  const loopStack: number[] = [];
  rawLines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    const issues: string[] = [];
    let suggestion = "";
    const isLoop = /\b(for|while|forEach|map|filter|reduce)\b/.test(line) || (/\w+\.forEach|for\s+\(/.test(line));
    const isSort = /\.sort\s*\(/.test(line) || /\bsort\s*\(/.test(line);
    const isBubble = /bubble|swap/.test(line.toLowerCase()) && /\.sort/.test(line.toLowerCase());
    if (isLoop) {
      loopCount++;
      const ind = indentOf(raw);
      if (loopStack.length > 0 && ind >= loopStack[loopStack.length - 1]) { nested = true; loopDepthCounts++; }
      loopStack.push(ind);
      if (loopDepthCounts >= 1) {
        issues.push("Nested loop — likely O(n²) or worse");
        suggestion = "Try a hash map / Set for lookups, early break, or split into a helper. Most nested loops collapse to O(n) with a map.";
      } else {
        issues.push("Single loop — check body cost");
        suggestion = "Keep the body O(1). Move heavy work (sort, map, string concat in a loop) outside.";
      }
    }
    // pop stack when dedent (rough)
    if (loopStack.length && !isLoop) {
      const ind = indentOf(raw);
      while (loopStack.length && ind <= (loopStack[loopStack.length - 1] ?? -1)) loopStack.pop();
    }
    if (isSort) { sorts = true; issues.push("Sort inside loop or method — O(n log n) each call"); suggestion = suggestion || "Sort once before the loop, not inside it."; }
    if (/\.length\s*===\s*0|!.*\.length/.test(line) && recursive) hasRecursionBase = true;
    if (/\+\+/.test(line) && nested) issues.push("Counter incremented in nested scope — verify termination");
    const isRecCall = [...funcs.keys()].some((fn) => new RegExp(`\\b${fn}\\s*\\(`).test(line) && !new RegExp(`(function|def)\\s+${fn}\\b`).test(line));
    if (isRecCall) {
      recursive = true;
      issues.push("Recursive call — check base case + stack depth");
      suggestion = suggestion || "Ensure a base case terminates every branch. For deep recursion, convert to an explicit stack/loop and add memoisation where branches repeat.";
    }
    if (/\.substring|\+=.*"\s*\+\s*|string.*\+/.test(line) && loopCount > 0) {
      issues.push("String building in a loop — can be O(n²) in some languages");
      suggestion = suggestion || "Use a list/array join or a StringBuilder where available.";
    }
    if (issues.length) lines.push({ line: idx + 1, code: raw.slice(0, 140), issues, suggestion });
  });
  if (nested) flags.push("Nested loop found — review for O(n²).");
  if (recursive) flags.push(hasRecursionBase ? "Recursion with base case — confirm termination on all branches." : "Recursion without a clear base case — add one before submitting.");
  if (sorts) flags.push("Sort detected — budget O(n log n).");
  if (loopCount === 0 && !recursive) {
    flags.push("No loops or recursion found — likely linear / constant time.");
    lines.push({ line: 1, code: "(whole program)", issues: ["No loops detected"], suggestion: "Time is driven by data size; keep lookups O(1) with maps." });
  }
  const overall = nested ? "O(n²) or worse — optimise" : recursive ? sorts ? "O(n log n) + recursion — check stack depth" : "O(n) / O(n log n)" : "O(n) or better";
  return { overall, time: overall, space: recursive ? "O(depth) call stack — add memoisation if repeating" : "O(1)–O(n) auxiliary", lines: lines.slice(0, 30), flags };
}

export const CODE_EXAMPLE = `function findPairs(nums) {
  const pairs = [];
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] + nums[j] === 10) pairs.push([i, j]);
    }
  }
  return pairs;
}`;

// ---------------- Seminar slides template ----------------
export type Slide = { title: string; points: string[]; notes: string };
export function buildSlideTemplate(topic: string, refs: LibraryEntry[]): Slide[] {
  const t = topic.trim() || "Your Seminar Topic";
  const refLine = refs.slice(0, 4).map((r) => `${r.code} ${r.title} (/library/${r.id})`).join("; ") || "Augur /courses library";
  return [
    { title: `Title — ${t}`, points: ["Your Name · Department · University", "Date · Course Code · Supervisor"], notes: "Introduce yourself briefly. State the seminar title exactly as approved, then promise three things: problem, evidence, and what you found." },
    { title: "Roadmap (30-second preview)", points: ["Why this topic matters", "What the library says", "Method + findings", "What it means for Nigerian practice"], notes: "Use the roadmap to set examiner expectations. Every slide that follows maps back to one of these four." },
    { title: "Introduction & problem", points: [`State the problem in one sentence: ${t}`, "Who is affected in Nigeria? Scale / cost / risk", "What happens if nothing changes?"], notes: "Start with a Nigerian example or Nigerian data where you can. Examiners reward local relevance over generic textbook lines." },
    { title: "Background & context", points: ["Brief history — where the idea came from", "Key terms defined (in your own words)", "Why LASU / Nigerian universities care now"], notes: "Define terms the examiner is likely to probe. Keep definitions short — one sentence each — and cite the library entry you read." },
    { title: "Literature review — what the library says", points: [`Library matches: ${refLine}`, "Two agreements, one disagreement (with citations)", "Gap the seminar fills"], notes: "Present the literature as a small debate, not a list. Name each source, then show where your topic agrees or disagrees." },
    { title: "Objectives & scope", points: ["Objective 1 (main)", "Objective 2 (method-level)", "Scope: what this seminar does and does not cover"], notes: "Say the scope out loud. Examiners test whether you can say what you deliberately excluded and why." },
    { title: "Methodology", points: ["Design / approach used", "Data or material examined", "How you checked reliability"], notes: "For a literature seminar, your method is how you selected and compared sources. For a field study, describe sampling and instruments in one slide." },
    { title: "Results / discussion", points: ["Finding 1 with evidence", "Finding 2 with counter-evidence", "Why the pattern makes sense"], notes: "Do not read the slide. Tell the story: pattern first, then the evidence, then the implication. Pause after each finding." },
    { title: "Implications for Nigeria", points: ["Practical / policy implication", "What changes for students / lecturers / industry", "A concrete next step"], notes: "Make it Nigerian and practical. One implication per stakeholder keeps Q&A manageable." },
    { title: "Limitations", points: ["Data or scope limits", "Assumption the examiner should know", "What a follow-up study would fix"], notes: "Owning limits early stops examiners from owning them for you. Keep this slide calm and honest." },
    { title: "Conclusion", points: ["Restate the answer to the problem", "Single most important takeaway", "Invitation for questions"], notes: "Close by answering the title slide. Finish on the takeaway sentence, not on a thank-you slide." },
    { title: "References (Augur /courses library)", points: refs.slice(0, 5).map((r) => `${r.code}: ${r.title} — /library/${r.id}`), notes: "Read the full formatted bibliography from the copy button below. Every entry is a real Augur library entry — no invented sources." },
  ];
}
