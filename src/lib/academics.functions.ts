import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { cleanAugurText, STYLE_RULES } from "@/lib/text-clean";
import { getLibraryEntry } from "@/lib/library-catalogue";
import { buildBankPaper } from "@/lib/exam-bank.server";
import { geminiText, GEMINI_FAST_MODEL } from "@/lib/gemini";

const MODEL = GEMINI_FAST_MODEL;

async function askJson(system: string, prompt: string): Promise<any> {
  // Direct Gemini (GEMINI_API_KEY).
  const raw: string = await geminiText(
    `${system}\n\nYou always reply with strict JSON only, no code fences.\n\n${STYLE_RULES}`,
    prompt,
    MODEL,
  );
  const match = raw.match(/[[{][\s\S]*[\]}]/);
  if (!match) throw new Error("Augur returned an unreadable answer, please try again.");
  try {
    return JSON.parse(match[0]);
  } catch {
    throw new Error("Augur returned an unreadable answer, please try again.");
  }
}

const clean = (s: unknown) => cleanAugurText(String(s ?? ""));

// ---------------- Live CBT exam simulator ----------------

export type ExamQuestion = {
  q: string;
  options: string[];
  answer: number;
  explanation: string;
  topic: string;
};

export const generateExam = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        subject: z.string().min(2).max(80),
        mode: z.enum(["jamb", "waec", "neco", "post-utme", "course"]),
        count: z.number().int().min(5).max(40),
        difficulty: z.enum(["easy", "standard", "hard"]).default("standard"),
        randomise: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ questions: ExamQuestion[]; title: string; source: "bank" | "generated" }> => {
    if (data.mode === "jamb" || data.mode === "waec" || data.mode === "neco") {
      const bankPaper = buildBankPaper({
        board: data.mode,
        subject: data.subject,
        count: data.count,
        difficulty: data.difficulty,
        randomise: data.randomise,
      });
      if (bankPaper) return { ...bankPaper, source: "bank" };
    }

    const framing =
      data.mode === "jamb"
        ? "Use real JAMB UTME syllabus topics and the exact JAMB question style and difficulty spread."
        : data.mode === "waec"
          ? "Use the WAEC WASSCE syllabus and the exact WASSCE objective paper style. Study how WAEC has phrased this topic across past papers and write brand new questions that test the same concepts. Never reproduce a past paper word for word."
          : data.mode === "neco"
            ? "Use the NECO SSCE syllabus and the exact NECO objective paper style. Study how NECO has phrased this topic across past papers and write brand new questions that test the same concepts. Never reproduce a past paper word for word."
            : data.mode === "post-utme"
              ? "Use Nigerian university Post UTME screening style: short, fast, mixed use of English and the candidate's subject."
              : "Use the Nigerian university course syllabus for this course code, first semester and second semester content, exactly as it is examined.";

    // A rotating spread so the same subject never returns the same paper twice.
    const seed = Math.random().toString(36).slice(2, 8);

    const parsed = await askJson(
      "You are a Nigerian examiner writing accurate computer based test questions with verified answers.",
      `Write ${data.count} multiple choice questions on: ${data.subject}.
${framing}
Difficulty: ${data.difficulty}.
${
  data.randomise
    ? `Paper reference ${seed}. Spread the questions across DIFFERENT topics of the syllabus and pick a different mix of topics, numbers and scenarios from any other paper you would normally write. Shuffle which option letter is correct.`
    : ""
}
Every question must have exactly four options and one correct option. The explanation must be two or three lines and must justify the correct answer.

Return ONLY JSON:
{"title":"short exam title","questions":[{"q":"string","options":["a","b","c","d"],"answer":0,"explanation":"string","topic":"string"}]}`,
    );

    let questions: ExamQuestion[] = (parsed?.questions ?? [])
      .filter((q: any) => q?.q && Array.isArray(q.options) && q.options.length === 4)
      .slice(0, data.count)
      .map((q: any) => ({
        q: clean(q.q),
        options: q.options.map((o: unknown) => clean(o)),
        answer: Math.max(0, Math.min(3, Number(q.answer) || 0)),
        explanation: clean(q.explanation),
        topic: clean(q.topic),
      }));

    if (data.randomise) {
      questions = questions
        .map((q) => {
          const idx = q.options.map((_, i) => i);
          for (let i = idx.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [idx[i], idx[j]] = [idx[j]!, idx[i]!];
          }
          return {
            ...q,
            options: idx.map((i) => q.options[i]!),
            answer: idx.indexOf(q.answer),
          };
        })
        .sort(() => Math.random() - 0.5);
    }

    if (questions.length === 0) throw new Error("Could not build that exam, please try another subject.");
    return { questions, title: clean(parsed?.title) || `${data.subject} practice test`, source: "generated" };

  });

// ---------------- Project topic generator + outline builder ----------------

export type ProjectTopic = { topic: string; rationale: string; scope: string; methods: string };

export const generateProjectTopics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        department: z.string().min(2).max(80),
        interest: z.string().max(200).optional(),
        level: z.string().max(10).default("400"),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<ProjectTopic[]> => {
    const parsed = await askJson(
      "You are a Nigerian university project supervisor who approves final year project topics.",
      `Suggest 6 final year project topics for a ${data.level} level ${data.department} student in a Nigerian university.${
        data.interest ? ` The student is interested in: ${data.interest}.` : ""
      }
Each topic must be feasible in Nigeria within one academic session, with data the student can realistically collect locally.

Return ONLY JSON:
{"topics":[{"topic":"string","rationale":"why it matters in the Nigerian context","scope":"what is covered and what is excluded","methods":"data sources, sample and analysis method"}]}`,
    );
    return (parsed?.topics ?? [])
      .slice(0, 8)
      .map((t: any) => ({
        topic: clean(t.topic),
        rationale: clean(t.rationale),
        scope: clean(t.scope),
        methods: clean(t.methods),
      }))
      .filter((t: ProjectTopic) => t.topic);
  });

export type ResearchOutline = {
  title: string;
  abstract: string;
  chapters: { heading: string; points: string[] }[];
  references: string[];
};

export const buildResearchOutline = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ topic: z.string().min(5).max(300), department: z.string().max(80).default("") }).parse(d),
  )
  .handler(async ({ data }): Promise<ResearchOutline> => {
    const parsed = await askJson(
      "You are a Nigerian university project supervisor who structures undergraduate research projects.",
      `Build the full five chapter research outline for this project topic: ${data.topic}${
        data.department ? ` (${data.department} department)` : ""
      }.
Follow the standard Nigerian undergraduate project format: Chapter One Introduction, Chapter Two Literature Review, Chapter Three Methodology, Chapter Four Results and Discussion, Chapter Five Summary Conclusion and Recommendations. Give the real sub headings under each chapter and what the student must write in each, with word budgets.

Return ONLY JSON:
{"title":"refined project title","abstract":"150 word abstract draft","chapters":[{"heading":"string","points":["string"]}],"references":["APA style reference suggestions"]}`,
    );
    return {
      title: clean(parsed?.title) || data.topic,
      abstract: clean(parsed?.abstract),
      chapters: (parsed?.chapters ?? []).slice(0, 8).map((c: any) => ({
        heading: clean(c.heading),
        points: (c.points ?? []).slice(0, 12).map((p: unknown) => clean(p)),
      })),
      references: (parsed?.references ?? []).slice(0, 10).map((r: unknown) => clean(r)),
    };
  });

// ---------------- Smart flashcards from library notes ----------------

export type Flashcard = { q: string; a: string };

export const generateCourseFlashcards = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ entryId: z.string().min(2).max(120), notes: z.string().max(12000).default("") }).parse(d),
  )
  .handler(async ({ data }): Promise<Flashcard[]> => {
    const entry = getLibraryEntry(data.entryId);
    const label = entry ? `${entry.code} ${entry.title} (${entry.department}, ${entry.level} level)` : data.entryId;
    const parsed = await askJson(
      "You are a Nigerian lecturer turning lecture notes into revision flashcards.",
      `Make 12 exam focused flashcards for ${label}.${
        data.notes ? `\n\nBase them strictly on these notes:\n${data.notes.slice(0, 10000)}` : ""
      }
Front is a short recall question, back is a complete but compact answer a student can memorise.

Return ONLY JSON: {"cards":[{"q":"string","a":"string"}]}`,
    );
    return (parsed?.cards ?? [])
      .slice(0, 20)
      .map((c: any) => ({ q: clean(c.q), a: clean(c.a) }))
      .filter((c: Flashcard) => c.q && c.a);
  });

// ---------------- Audio summary text ----------------

export const summariseForAudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ text: z.string().min(50).max(20000), label: z.string().max(120).default("") }).parse(d))
  .handler(async ({ data }): Promise<{ script: string }> => {
    const parsed = await askJson(
      "You are a Nigerian lecturer recording a short spoken revision summary for students.",
      `Turn this material into a spoken summary script of about 250 words that a student can listen to and understand without seeing the text.${
        data.label ? ` The material is ${data.label}.` : ""
      }
Speak in flowing sentences, no bullet points, no headings.

Material:
${data.text.slice(0, 15000)}

Return ONLY JSON: {"script":"string"}`,
    );
    const script = clean(parsed?.script);
    if (!script) throw new Error("Could not build the audio summary, please try again.");
    return { script };
  });

// ---------------- Graduate seminar slide generator ----------------

export type SeminarSlide = { title: string; points: string[]; notes: string };

export const buildSeminarSlides = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ topic: z.string().min(3).max(300), department: z.string().max(120).default("") }).parse(d),
  )
  .handler(async ({ data }): Promise<{ slides: SeminarSlide[] }> => {
    const parsed = await askJson(
      "You are a Nigerian postgraduate supervisor turning a raw topic into an examiner-ready seminar presentation.",
      `Build a 10-12 slide seminar outline for this research topic: ${data.topic}.${data.department ? ` Department: ${data.department}.` : ""}
Structure: slide 1 title slide, then introduction & problem, background, literature review, objectives, methodology, results, implications, limitations, conclusion, references slide.
Each slide: title (short), 3-5 bullet points (specific, no filler), speaker notes (2-3 sentences telling the presenter what to say, with timing cue).
Write for a Nigerian university examiner: clear Nigerian context, no invented statistics or fake citations.

Return ONLY JSON: {"slides":[{"title":"string","points":["string"],"notes":"string"}]}`,
    );
    const slides = ((parsed?.slides ?? []) as any[])
      .slice(0, 12)
      .map((s: any) => ({
        title: clean(s.title),
        points: Array.isArray(s.points) ? s.points.slice(0, 6).map((p: unknown) => clean(p)).filter(Boolean) : [],
        notes: clean(s.notes),
      }))
      .filter((s: SeminarSlide) => s.title && s.points.length > 0);
    if (slides.length < 6) throw new Error("Could not build a full seminar outline, please try again.");
    return { slides };
  });

// ---------------- Premium Toolbox (paywalled, server-gated) ----------------
// Tier helpers mirror src/lib/chat.functions.ts. Source of truth is
// profiles.subscription_tier. Premium NEVER grants admin (admin is owner-only
// in src/lib/admin.functions.ts). All checks run BEFORE any model call, and
// usage logging is best-effort so the tools work even if the optional SQL
// (supabase/migrations/20261209150000_premium_toolbox_quota.sql) has not been
// run yet.

const TOOLBOX_PAID_MSG = "This Premium Toolbox feature is for Basic and Professor members — upgrade to unlock";
const TOOLBOX_LECTURER_MSG = "This Premium Toolbox feature is for Professor (Lecturer Premium) members — upgrade to unlock";

async function toolboxTier(supabase: any, userId: string): Promise<string> {
  const { data } = await supabase.from("profiles").select("subscription_tier").eq("id", userId).maybeSingle();
  return String((data as any)?.subscription_tier ?? "free");
}

function toolboxIsPaid(tier: string) {
  return !!tier && tier !== "free" && tier.trim().length > 0;
}

function toolboxIsLecturer(tier: string) {
  return String(tier).trim() === "lecturer";
}

async function requirePaidToolbox(context: any, tool: string) {
  const tier = await toolboxTier(context.supabase, context.userId);
  if (!toolboxIsPaid(tier)) throw new Error(TOOLBOX_PAID_MSG);
  await logToolboxUse(context, tool);
  return { tier };
}

async function requireLecturerToolbox(context: any, tool: string) {
  const tier = await toolboxTier(context.supabase, context.userId);
  if (!toolboxIsLecturer(tier)) throw new Error(TOOLBOX_LECTURER_MSG);
  await logToolboxUse(context, tool);
  return { tier };
}

async function logToolboxUse(context: any, tool: string) {
  try {
    await (context.supabase as any).from("premium_tool_usage").insert({ user_id: context.userId, tool });
  } catch {
    // Optional table — never break the tool if the SQL has not been run.
  }
}

const strArr = (v: unknown, max = 12): string[] =>
  (Array.isArray(v) ? v.slice(0, max).map((x) => clean(x)).filter(Boolean) : []);

// 1 — Assignment blueprint (Basic / any paid)
export type AssignmentBlueprint = {
  title: string;
  overview: string;
  structure: string[];
  checklist: string[];
  marksPlan: string[];
  pitfalls: string[];
};

export const buildAssignmentBlueprint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ title: z.string().min(3).max(300), courseCode: z.string().max(20).default("") }).parse(d),
  )
  .handler(async ({ data, context }): Promise<AssignmentBlueprint> => {
    await requirePaidToolbox(context, "assignment");
    const parsed = await askJson(
      "You are a Nigerian university lecturer turning an assignment title into a marks-winning blueprint.",
      `Assignment title: ${data.title}.${data.courseCode ? ` Course code: ${data.courseCode}.` : ""}
Give the exact section order a Nigerian lecturer expects, what goes in each section, the order to submit in, and how marks are usually split.
Return ONLY JSON: {"title":"string","overview":"2 sentence overview","structure":["section 1: what belongs there", "section 2: what belongs there", "section 3: what belongs there", "section 4: what belongs there"],"checklist":["5-7 submission checklist items"],"marksPlan":["3-5 mark allocation items, e.g. Content 40%, structure 20%"],"pitfalls":["3-5 common marks-lost pitfalls"]}`,
    );
    return {
      title: clean(parsed?.title) || data.title,
      overview: clean(parsed?.overview),
      structure: strArr(parsed?.structure),
      checklist: strArr(parsed?.checklist),
      marksPlan: strArr(parsed?.marksPlan),
      pitfalls: strArr(parsed?.pitfalls),
    };
  });

// 2 — CGPA rescue plan (Basic / any paid)
export type RescuePlan = {
  requiredAverage: number;
  feasible: boolean;
  headline: string;
  verdict: string;
  steps: string[];
  weeklyFocus: string[];
};

export const buildRescuePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        currentCgpa: z.number().min(0).max(7),
        targetCgpa: z.number().min(0).max(7),
        completedUnits: z.number().int().min(1).max(300).default(50),
        remainingUnits: z.number().int().min(1).max(300),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<RescuePlan> => {
    await requirePaidToolbox(context, "rescue");
    const total = data.completedUnits + data.remainingUnits;
    const rawRequired = (data.targetCgpa * total - data.currentCgpa * data.completedUnits) / data.remainingUnits;
    const requiredAverage = Math.round(Math.max(0, rawRequired) * 100) / 100;
    const feasible = rawRequired <= 5 && data.targetCgpa >= data.currentCgpa;
    const parsed = await askJson(
      "You are a Nigerian university academic adviser building an honest CGPA rescue plan.",
      `Current CGPA: ${data.currentCgpa}, target CGPA: ${data.targetCgpa}, completed units: ${data.completedUnits}, remaining units: ${data.remainingUnits}. The arithmetic required average per remaining unit is ${requiredAverage} (5.00 = straight A). Be honest about feasibility.
Return ONLY JSON: {"headline":"short headline with the required average","verdict":"honest 2-3 sentence verdict","steps":["5-7 concrete step-by-step actions"],"weeklyFocus":["4 weekly focus items"]}`,
    );
    return {
      requiredAverage,
      feasible,
      headline: clean(parsed?.headline) || `You need about ${requiredAverage.toFixed(2)} per remaining unit`,
      verdict: clean(parsed?.verdict),
      steps: strArr(parsed?.steps),
      weeklyFocus: strArr(parsed?.weeklyFocus),
    };
  });

// 3 — Semester planner (Basic / any paid)
export type PlannerWeek = { week: string; focus: string[]; task: string };
export type SemesterPlan = { overview: string; weeks: PlannerWeek[] };

export const buildSemesterPlanner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ examDate: z.string().min(4).max(30), courses: z.string().min(2).max(500), hoursPerDay: z.number().min(1).max(12) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<SemesterPlan> => {
    await requirePaidToolbox(context, "semester_plan");
    const parsed = await askJson(
      "You are a Nigerian university study planner building a week-by-week semester plan.",
      `Exam date: ${data.examDate}. Courses: ${data.courses}. Study time available: ${data.hoursPerDay} hours per day. Build a realistic week-by-week plan up to the exam, covering every course, with a weekly revision loop and a final-week mock strategy.
Return ONLY JSON: {"overview":"2 sentence overview","weeks":[{"week":"Week 1","focus":["topic 1","topic 2"],"task":"concrete task for the week"}]} — at least 4 weeks, at most 10.`,
    );
    const weeks = (Array.isArray(parsed?.weeks) ? parsed.weeks : [])
      .slice(0, 10)
      .map((w: any) => ({ week: clean(w?.week) || "Week", focus: strArr(w?.focus), task: clean(w?.task) }))
      .filter((w: PlannerWeek) => w.week);
    if (!weeks.length) throw new Error("Could not build that plan, please try again.");
    return { overview: clean(parsed?.overview), weeks };
  });

// 4 — Exam countdown plan (Lecturer only)
export const buildExamCountdownPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        board: z.enum(["jamb", "waec", "neco"]),
        subjects: z.string().min(2).max(500),
        examDate: z.string().min(4).max(30),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<SemesterPlan> => {
    await requireLecturerToolbox(context, "exam_plan");
    const parsed = await askJson(
      "You are a Nigerian exam coach (JAMB/WAEC/NECO) building a countdown drill plan.",
      `Board: ${data.board.toUpperCase()}, subjects: ${data.subjects}, exam date: ${data.examDate}. Build a 30-day style week-by-week drill plan: past-question patterns, timed drills, theory marking practice, and what to do in the final 3 days. Use the exact syllabus topics for that board.
Return ONLY JSON: {"overview":"2 sentence overview","weeks":[{"week":"Week 1","focus":["topic 1","topic 2"],"task":"concrete drill task"}]} — at least 4 weeks, at most 8.`,
    );
    const weeks = (Array.isArray(parsed?.weeks) ? parsed.weeks : [])
      .slice(0, 8)
      .map((w: any) => ({ week: clean(w?.week) || "Week", focus: strArr(w?.focus), task: clean(w?.task) }))
      .filter((w: PlannerWeek) => w.week);
    if (!weeks.length) throw new Error("Could not build that plan, please try again.");
    return { overview: clean(parsed?.overview), weeks };
  });

// 5 — Theory answer marking (Lecturer only)
export type TheoryPoint = { point: string; mark: string; status: string };
export type TheoryMark = {
  scoreEstimate: string;
  verdict: string;
  points: TheoryPoint[];
  improvements: string[];
};

export const markTheoryAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        board: z.enum(["jamb", "waec", "neco"]),
        subject: z.string().min(2).max(80),
        question: z.string().min(5).max(2000),
        answer: z.string().min(10).max(4000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<TheoryMark> => {
    await requireLecturerToolbox(context, "theory_mark");
    const parsed = await askJson(
      "You are a WAEC/NECO/JAMB examiner marking a theory answer mark by mark.",
      `Board: ${data.board.toUpperCase()}, subject: ${data.subject}. Question: ${data.question}. Student answer: ${data.answer}.
Mark it the way the examiner marks it: point by point, showing where marks are won and where they are lost. Do not invent marks beyond the question's allocation; estimate honestly.
Return ONLY JSON: {"scoreEstimate":"e.g. 6/10 with the max clear","verdict":"2 sentence examiner verdict","points":[{"point":"marking point","mark":"1 mark","status":"earned or missed"}],"improvements":["3-5 specific improvements"]}`,
    );
    const points = (Array.isArray(parsed?.points) ? parsed.points : [])
      .slice(0, 12)
      .map((p: any) => ({ point: clean(p?.point), mark: clean(p?.mark) || "1 mark", status: clean(p?.status) || "missed" }))
      .filter((p: TheoryPoint) => p.point);
    if (!points.length) throw new Error("Could not mark that answer, please try again.");
    return {
      scoreEstimate: clean(parsed?.scoreEstimate) || "—",
      verdict: clean(parsed?.verdict),
      points,
      improvements: strArr(parsed?.improvements),
    };
  });

// 6 — Snap solve (Basic / any paid)
export type SnapSolution = { answer: string; steps: string[]; checks: string[]; tip: string };

export const buildSnapSolve = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ question: z.string().min(5).max(5000) }).parse(d))
  .handler(async ({ data, context }): Promise<SnapSolution> => {
    await requirePaidToolbox(context, "snap");
    const parsed = await askJson(
      "You are a Nigerian lecturer solving a pasted question with full working.",
      `Question: ${data.question}
Solve it completely with step-by-step working, a final answer line, and 3 quick checks the student can do to verify. Nigerian university / exam style.
Return ONLY JSON: {"answer":"final answer","steps":["step 1","step 2","step 3","step 4","step 5"],"checks":["check 1","check 2","check 3"],"tip":"one exam tip"}`,
    );
    const steps = strArr(parsed?.steps);
    if (!steps.length) throw new Error("Could not solve that question, please try again.");
    return { answer: clean(parsed?.answer), steps, checks: strArr(parsed?.checks), tip: clean(parsed?.tip) };
  });
