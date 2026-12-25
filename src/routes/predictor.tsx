import { pageMeta, canonical, serviceJsonLd } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
// libraries.dev border-beam (MIT, Jakub Antalik): soft breathing glow around
// the headline result card. Lazy, only fetched when a result is on screen;
// stills under prefers-reduced-motion (handled inside the package).
const BorderBeamLazy = lazy(() =>
  import("border-beam").then((m) => ({ default: m.BorderBeam })),
);
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PredictorHistory } from "@/components/predictor-history";
import { toast } from "sonner";
import { PageHero } from "@/components/page-hero";
import { saveHistory } from "@/lib/history";
import {
  enqueuePrediction,
  predictionClientId,
  removeQueuedPrediction,
  PREDICTIONS_SYNCED_EVENT,
  type PredictionPayload,
} from "@/lib/prediction-outbox";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import {
  loadDynamicCourses,
  loadDynamicUniversities,
  mergeCourses,
  mergeUniversities,
  toBaseCourse,
  type SourcedUniversity,
  type SourcedCourse,
} from "@/lib/dynamic-catalog";
import {
  predict,
  INTEREST_OPTIONS,
  GRADE_OPTIONS,
  SUBJECT_COMBOS,
  UNIVERSITIES,
  BASE_COURSES,
  getUniversity,
  type PredictorInput,
  type PredictorResult,
  type CoursePrediction,
  type OLevelGrade,
  type University,
} from "@/lib/predictor";
import { searchUniversities, sortUniversities } from "@/lib/universities";
import {
  Sparkles,
  TrendingUp,
  Award,
  AlertTriangle,
  BookOpen,
  GraduationCap,
  RotateCcw,
  Download,
  CheckCircle2,
  XCircle,
  Save,
  Check,
} from "lucide-react";


export const Route = createFileRoute("/predictor")({
  validateSearch: (search: Record<string, unknown>) => ({
    universityId: typeof search.universityId === "string" ? search.universityId : undefined,
  }),
  head: () => ({
    meta: pageMeta({
      title: "University Admission Predictor in Nigeria | Augur.edu",
      description:
        "Predict the course you can study at LASU, UNILAG, UI, OAU, UNN, ABU and more from your JAMB, Post-UTME and O'Level scores.",
      path: "/predictor",
    }),
    links: canonical("/predictor"),
    scripts: serviceJsonLd({
      name: "Nigerian University Admission Predictor",
      serviceType: "Admission chance prediction",
      description:
        "Screening-formula admission prediction for Nigerian universities using JAMB, Post-UTME and O'Level results.",
      path: "/predictor",
    }),
  }),

  component: PredictorPage,
});

const DEFAULT_GRADES: OLevelGrade[] = ["B3", "B3", "C4", "C4", "C5"];

const O_LEVEL_LABELS = ["English Language", "Mathematics", "Subject 3", "Subject 4", "Subject 5"];

const DEFAULTS: PredictorInput = {
  universityId: "lasu",
  jambScore: 220,
  postUtmeScore: 65,
  oLevelGrades: DEFAULT_GRADES,
  subjectCombo: "science",
  isIndigene: true,
  interests: ["tech", "science"],
};

function PredictorPage() {
  const search = Route.useSearch();
  const [sourcedUnis, setSourcedUnis] = useState<SourcedUniversity[]>([]);
  const [sourcedCourses, setSourcedCourses] = useState<SourcedCourse[]>([]);
  const [customUniversity, setCustomUniversity] = useState("");
  const [uniQuery, setUniQuery] = useState("");
  const [useCustomUniversity, setUseCustomUniversity] = useState(false);
  useEffect(() => {
    setSourcedUnis(loadDynamicUniversities());
    setSourcedCourses(loadDynamicCourses());
  }, []);
  const universities = useMemo(() => {
    const base = mergeUniversities(UNIVERSITIES, sourcedUnis);
    const name = customUniversity.trim();
    if (!name || base.some((u) => u.name.toLowerCase() === name.toLowerCase())) return base;
    return [...base, { id: "custom-uni", name, shortName: name, type: "Private" as const, state: "Nigeria", formula: { jamb: 50, postUtme: 30, oLevel: 20 }, competitivenessMod: 0, indigeneBonus: 0, generalCutoff: null, cutoffStatus: "not-published" as const, formulaAssumed: true, notes: "Your university — type any name; estimates use a standard screening formula." }];
  }, [sourcedUnis, customUniversity]);
  const sortedUniversities = useMemo(() => sortUniversities(universities), [universities]);
  const uniSuggestions = useMemo(
    () =>
      uniQuery.trim() && !universities.some((u) => u.name.toLowerCase() === uniQuery.trim().toLowerCase())
        ? searchUniversities(uniQuery, sortedUniversities).slice(0, 6)
        : [],
    [uniQuery, sortedUniversities, universities],
  );
  const extraCourses = useMemo(() => sourcedCourses.map(toBaseCourse), [sourcedCourses]);
  const [input, setInput] = useState<PredictorInput>(DEFAULTS);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("auguredu_my_university") || "";
      if (saved) { setCustomUniversity(saved); }
    } catch {}
  }, []);
  const [result, setResult] = useState<PredictorResult | null>(null);
  const [historyRev, setHistoryRev] = useState(0);
  useEffect(() => {
    const id = (search as any)?.universityId as string | undefined;
    if (id) {
      setInput((prev) => ({ ...prev, universityId: id }));
    }
  }, [(search as any)?.universityId]);

  const update = <K extends keyof PredictorInput>(k: K, v: PredictorInput[K]) =>
    setInput((p) => ({ ...p, [k]: v }));

  const updateGrade = (idx: number, grade: OLevelGrade) =>
    setInput((p) => {
      const next = [...p.oLevelGrades];
      next[idx] = grade;
      return { ...p, oLevelGrades: next };
    });

  const toggleInterest = (id: string) =>
    setInput((p) => ({
      ...p,
      interests: p.interests.includes(id)
        ? p.interests.filter((i) => i !== id)
        : [...p.interests, id],
    }));

  const run = () => {
    const r = predict(input, universities, extraCourses);
    setResult(r);
    saveHistory(input, r);
    setTimeout(() => setHistoryRev(v => v + 1), 50);
    setTimeout(() => {
      document.getElementById("result")?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const reset = () => {
    setInput(DEFAULTS);
    setResult(null);
  };

  const downloadPdf = () => {
    if (!result) return;
    generatePdf(input, result, universities);
  };

  const { user } = useAuth();
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "queued">(
    "idle",
  );

  const savePrediction = async () => {
    if (!result || !user) return;
    const top = result.topCourses[0];
    const payload: PredictionPayload = {
      user_id: user.id,
      label: top ? `${top.course} (JAMB ${input.jambScore})` : `JAMB ${input.jambScore}`,
      input: input as never,
      result: result as never,
      jamb_score: input.jambScore,
      aggregate_score: result.aggregateScore,
      top_course: top?.course ?? null,
      top_course_chance: top?.admissionChance ?? null,
    };
    const clientId = predictionClientId(payload);
    // Offline: keep the save on this device and sync it later —
    // never fake a profile save that did not reach the server.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueuePrediction(clientId, payload);
      setSaveState("queued");
      return;
    }
    setSaveState("saving");
    const { error } = await supabase.from("predictions").insert(payload as never);
    if (error) {
      console.error(error);
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        enqueuePrediction(clientId, payload);
        setSaveState("queued");
      } else {
        setSaveState("error");
      }
    } else {
      removeQueuedPrediction(clientId);
      setSaveState("saved");
      setTimeout(() => setSaveState("idle"), 3000);
    }
  };

  // Queued offline saves flip to "saved" once the outbox sync confirms.
  useEffect(() => {
    const onSynced = () => {
      setSaveState((prev) => (prev === "queued" ? "saved" : prev));
    };
    window.addEventListener(PREDICTIONS_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(PREDICTIONS_SYNCED_EVENT, onSynced);
  }, []);


  const uni = getUniversity(input.universityId, universities);

  return (
    <div className="page-enter relative min-h-screen bg-background text-foreground"><div className="pointer-events-none absolute inset-0 overflow-hidden"><div className="orb orb-float left-[-100px] top-0 h-[360px] w-[360px] bg-cyan-400/18" /><div className="orb orb-float-slow right-[-120px] top-20 h-[400px] w-[400px] bg-violet-500/20" /><div className="absolute inset-0 bg-grid opacity-60" /></div>
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-20">
        <PageHero
          eyebrow="Nigerian universities — JAMB course predictor"
          title={<>What can I study at <span className="text-gradient">{uni.shortName}</span>?</>}
          lede={<>Pick your target university, then enter your JAMB, Post-UTME and O&apos;Level. We&apos;ll match you with courses you actually have a shot at — and you can download the full breakdown as a PDF.</>}
        />

        {/* Form */}
        <div className="mt-12 glass rounded-3xl p-8 md:p-10">
          <p className="mb-6 text-xs leading-relaxed text-muted-foreground">
            The starting scores and grades below are sample values so you can see how it works. Change them to your own before you predict — the result only matches you if the numbers are yours.
          </p>
          {/* University selector */}
          <div className="mb-8">
            <label className="text-sm font-medium text-muted-foreground">
              Target university
            </label>
            <input aria-label="Target university"
              value={uniQuery}
              onChange={(e) => {
                const v = e.target.value;
                setUniQuery(v);
                const exact = universities.find((u) => u.name.toLowerCase() === v.trim().toLowerCase());
                if (exact) {
                  update("universityId", exact.id);
                  setUseCustomUniversity(false);
                  return;
                }
                const byShort = universities.find(
                  (u) => u.shortName.toLowerCase().replace(/\s+/g, "") === v.trim().toLowerCase().replace(/\s+/g, ""),
                );
                if (byShort) {
                  update("universityId", byShort.id);
                  setUseCustomUniversity(false);
                }
              }}
              list="predictor-university-options"
              placeholder="Search by name or abbreviation — e.g. Lagos, UNILAG, Nsukka"
              className="mt-3 w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm outline-none focus:border-primary"
            />
            <datalist id="predictor-university-options">
              {sortedUniversities.map((u) => (
                <option key={u.id} value={u.name} label={`${u.shortName} — ${u.state}`} />
              ))}
            </datalist>
            {uniSuggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {uniSuggestions.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      update("universityId", u.id);
                      setUseCustomUniversity(false);
                      setUniQuery(u.name);
                    }}
                    className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary"
                  >
                    {u.name} ({u.shortName})
                  </button>
                ))}
              </div>
            )}
            <select aria-label="Target university"
              value={input.universityId}
              onChange={(e) => update("universityId", e.target.value)}
              className="mt-3 w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-foreground focus:border-primary focus:outline-none"
            >
              {(["Federal", "State", "Private"] as const).map((group) => (
                <optgroup key={group} label={`${group} universities`}>
                  {sortedUniversities.filter((u) => u.type === group).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.shortName}) — {u.state}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="mt-2 text-xs text-muted-foreground">
              {uni.shortName} screening: {uni.formula.jamb}% JAMB + {uni.formula.postUtme}% Post-UTME
              {uni.formula.oLevel > 0 ? ` + ${uni.formula.oLevel}% O'Level` : " (O'Level eligibility only)"}
              {uni.indigeneBonus > 0 ? ` • ${uni.state} indigene bonus ~${uni.indigeneBonus} marks` : ""}
              {uni.generalCutoff !== null
                ? ` • General cutoff ${uni.generalCutoff}${uni.cutoffSource ? ` (JAMB ${uni.cutoffSource.year} submitted minimum${uni.cutoffSource.year >= 2026 ? "" : " — confirm current year"})` : ""}`
                : " • General cutoff: not published (JAMB 2026 national benchmark: 150+)"}
              {uni.formulaAssumed ? " • Screening formula assumed (50/30/20) — no published weighting applied" : ""}
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={useCustomUniversity} onChange={(e) => { setUseCustomUniversity(e.target.checked); if (e.target.checked && customUniversity.trim()) update("universityId", "custom-uni"); }} />
                University not listed? Type the university you are in
              </label>
              {useCustomUniversity && (
                <div className="flex gap-2">
                  <input aria-label="Custom university" value={customUniversity} onChange={(e) => { setCustomUniversity(e.target.value); update("universityId", "custom-uni"); }} list="predictor-university-options" placeholder="e.g. University of Lagos — or type yours" className="flex-1 rounded-xl border border-border bg-surface px-4 py-3 text-sm outline-none focus:border-primary" />
                  <button type="button" onClick={async () => { const v = customUniversity.trim(); if (!v) return; try { window.localStorage.setItem("auguredu_my_university", v); } catch {} if (user) { await supabase.from("profiles").update({ school: v }).eq("id", user.id); toast.success("Saved to your profile"); } else { toast.success("Saved on this device"); } }} className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground">Save to profile</button>
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-7 md:grid-cols-2">
            <SliderField
              label="JAMB UTME score"
              suffix=" / 400"
              value={input.jambScore}
              min={120}
              max={400}
              step={1}
              onChange={(v) => update("jambScore", v)}
            />
            <SliderField
              label="Post-UTME / Screening"
              suffix=" / 100"
              value={input.postUtmeScore}
              min={0}
              max={100}
              step={1}
              onChange={(v) => update("postUtmeScore", v)}
            />
          </div>

          {/* O'Level grades */}
          <div className="mt-8">
            <label className="text-sm font-medium text-muted-foreground">
              O'Level grades (WAEC/NECO) — 5 best subjects
            </label>
            <div className="mt-3 grid gap-3 md:grid-cols-5">
              {input.oLevelGrades.map((g, i) => (
                <div key={i}>
                  <div className="mb-1.5 text-xs text-muted-foreground">
                    {O_LEVEL_LABELS[i]}
                  </div>
                  <select aria-label={O_LEVEL_LABELS[i]}
                    value={g}
                    onChange={(e) => updateGrade(i, e.target.value as OLevelGrade)}
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium text-foreground focus:border-primary focus:outline-none"
                  >
                    {GRADE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* Subject combo */}
          <div className="mt-8">
            <label className="text-sm font-medium text-muted-foreground">
              SSCE / JAMB subject combination
            </label>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
              {SUBJECT_COMBOS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => update("subjectCombo", t.id)}
                  className={`min-h-[44px] min-w-0 rounded-xl border px-4 py-3 text-sm font-medium transition-all ${
                    input.subjectCombo === t.id
                      ? "border-primary bg-primary/15 text-foreground glow-primary"
                      : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Indigene — only shown when the selected uni has a bonus */}
          {uni.indigeneBonus > 0 && (
            <div className="mt-8">
              <label className="text-sm font-medium text-muted-foreground">
                Are you an indigene of {uni.state} State?{" "}
                <span className="text-xs text-primary">
                  (+{uni.indigeneBonus} bonus marks for indigenes)
                </span>
              </label>
              <div className="mt-3 grid min-w-0 grid-cols-2 gap-2">
                {[
                  { id: true, label: `Yes — ${uni.state} indigene` },
                  { id: false, label: "No / other state" },
                ].map((t) => (
                  <button
                    key={String(t.id)}
                    onClick={() => update("isIndigene", t.id)}
                    className={`min-h-[44px] min-w-0 rounded-xl border px-4 py-3 text-sm font-medium transition-all ${
                      input.isIndigene === t.id
                        ? "border-primary bg-primary/15 text-foreground glow-primary"
                        : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Interests */}
          <div className="mt-8">
            <label className="text-sm font-medium text-muted-foreground">
              Areas you're interested in
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((opt) => {
                const active = input.interests.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    onClick={() => toggleInterest(opt.id)}
                    className={`rounded-full border px-4 py-2 text-sm transition-all ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <button
              onClick={run}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-8 py-3.5 text-sm font-medium text-primary-foreground transition-all hover:glow-primary"
            >
              <Sparkles className="h-4 w-4" />
              Predict my {uni.shortName} course
            </button>
            <button
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-full border border-border px-4 sm:px-6 py-3.5 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>


        {/* Result */}
        {result && (
          <ResultPanel
            result={result}
            input={input}
            onDownload={downloadPdf}
            onSave={savePrediction}
            saveState={saveState}
            isAuthed={!!user}
          />
        )}

        <div className="mt-16">
          <PredictorHistory refreshKey={historyRev} />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label className="text-sm font-medium text-muted-foreground">{label}</label>
        <span className="font-display text-xl font-semibold text-foreground">
          {value}
          <span className="text-sm font-normal text-muted-foreground">{suffix}</span>
        </span>
      </div>
      <input aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="mt-3 w-full accent-primary"
      />
    </div>
  );
}

function ResultPanel({
  result,
  input,
  onDownload,
  onSave,
  saveState,
  isAuthed,
}: {
  result: PredictorResult;
  input: PredictorInput;
  onDownload: () => void;
  onSave: () => void;
  saveState: "idle" | "saving" | "saved" | "error" | "queued";
  isAuthed: boolean;
}) {
  const top = result.topCourses[0];
  return (
    <div id="result" className="page-enter mt-16 scroll-mt-20 space-y-6">
      <div className="text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3 py-1 text-xs font-medium text-primary">
          Your {result.universityName} forecast
        </div>
        <h2 className="mt-3 font-display text-4xl font-semibold md:text-5xl">
          Here's where you'll likely <span className="text-gradient">land</span>.
        </h2>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onDownload}
            className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 sm:px-6 py-3 text-sm font-medium text-foreground transition-all hover:bg-primary/20 hover:glow-primary"
          >
            <Download className="h-4 w-4" />
            Download PDF report
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-full border border-border px-4 sm:px-6 py-3 text-sm font-medium text-foreground hover:bg-white/5"
          >
            Print / save as PDF
          </button>
          <button
            onClick={async () => {
              const url = window.location.href;
              const text = `My Augur.edu prediction: ${result.aggregateScore}/100 aggregate${result.topCourses[0] ? `, best fit ${result.topCourses[0].course} (${result.topCourses[0].admissionChance}%)` : ""} at ${result.universityName}`;
              try {
                if ((navigator as any).share) { await (navigator as any).share({ title: "Augur.edu prediction", text, url }); }
                else { await navigator.clipboard.writeText(`${text} — ${url}`); alert("Prediction copied to clipboard."); }
              } catch { /* dismissed */ }
            }}
            className="inline-flex items-center gap-2 rounded-full border border-border px-4 sm:px-6 py-3 text-sm font-medium text-foreground hover:bg-white/5"
          >
            Share result
          </button>
          {isAuthed ? (
            <button
              onClick={onSave}
              disabled={saveState === "saving" || saveState === "saved" || saveState === "queued"}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 sm:px-6 py-3 text-sm font-medium text-primary-foreground transition-all hover:glow-primary disabled:opacity-70"
            >
              {saveState === "saved" ? (
                <>
                  <Check className="h-4 w-4" /> Saved to profile
                </>
              ) : saveState === "queued" ? (
                <>
                  <Check className="h-4 w-4" /> Saved on this device
                </>
              ) : saveState === "saving" ? (
                <>
                  <Save className="h-4 w-4 animate-pulse" /> Saving…
                </>
              ) : saveState === "error" ? (
                <>
                  <Save className="h-4 w-4" /> Retry save
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" /> Save to my profile
                </>
              )}
            </button>
          ) : (
            <Link
              to="/auth"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 sm:px-6 py-3 text-sm font-medium text-primary-foreground transition-all hover:glow-primary"
            >
              <Save className="h-4 w-4" />
              Sign in to save
            </Link>
          )}
        </div>
        {saveState === "error" && (
          <p className="mt-3 text-xs text-accent">
            Couldn't save — please try again.
          </p>
        )}
        {saveState === "queued" && (
          <p className="mt-3 text-xs text-muted-foreground">
            Saved on this device — will sync when you're back online.
          </p>
        )}
      </div>


      {/* Top metrics */}
      <div className="grid gap-5 md:grid-cols-3">
        {(() => {
          const aggCard = (
            <MetricCard
              icon={TrendingUp}
              label="Aggregate screening score"
              tilt
              value={`${result.aggregateScore}`}
              unit="/100"
              hint={`JAMB ${input.jambScore} • Post-UTME ${input.postUtmeScore} • O'Level ${result.oLevelPoints}/30`}
            />
          );
          return (
            <Suspense fallback={aggCard}>
              <BorderBeamLazy size="pulse-inner" colorVariant="sunset" strength={0.75} className="h-full [&>div]:h-full">
                {aggCard}
              </BorderBeamLazy>
            </Suspense>
          );
        })()}
        <MetricCard
          icon={GraduationCap}
          label="Best-fit course chance"
          value={`${top?.admissionChance ?? 0}`}
          unit="%"
          hint={top ? top.course : "No eligible course found"}
          accent
        />
        <MetricCard
          icon={Award}
          label="Top course match"
          value={top?.course ?? "—"}
          hint={top ? `${top.faculty} • Cutoff ${top.cutoff ?? "not published"}` : "Adjust your combo"}
          small
        />
      </div>

      {/* Score breakdown */}
      <div className="glass rounded-3xl p-8">
        <h3 className="font-display text-xl font-semibold">Predictor breakdown</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          How {result.universityName}'s screening formula composes your aggregate score.
        </p>
        <div className="mt-6 space-y-4">
          {result.breakdown.map((b) => (
            <div key={b.label}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium text-foreground">{b.label}</span>
                <span className="font-display text-base font-semibold text-foreground">
                  {b.value}
                  <span className="ml-1 text-xs text-muted-foreground">
                    / {b.weight}
                  </span>
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface">
                <div
                  className="bar-fill h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-500 shadow-[0_0_18px_rgba(34,211,238,0.7)]"
                  style={{ "--bar-w": `${Math.min(100, Math.max(0, (b.value / Math.max(b.weight, 1)) * 100))}%` } as React.CSSProperties}
                />
              </div>
              <div className="mt-1.5 text-xs text-muted-foreground">{b.detail}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Top courses */}
      <div className="glass rounded-3xl p-8">
        <h3 className="font-display text-xl font-semibold">
          Top {result.topCourses.length} recommended courses at {result.universityName}
        </h3>
        <div className="mt-5 space-y-3">
          {result.topCourses.map((c) => (
            <CourseRow key={c.course} c={c} />
          ))}
          {result.topCourses.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No eligible courses for your subject combination. Try a different combo.
            </p>
          )}
        </div>
      </div>

      {/* Alternatives */}
      {result.alternativeCourses.length > 0 && (
        <div className="glass rounded-3xl p-8">
          <h3 className="font-display text-xl font-semibold">
            Backup / change-of-course options
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Lower cutoffs — solid safety nets if your first choice falls through.
          </p>
          <div className="mt-5 space-y-3">
            {result.alternativeCourses.map((c) => (
              <CourseRow key={c.course} c={c} />
            ))}
          </div>
        </div>
      )}

      {/* Strengths & weaknesses */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="glass rounded-3xl p-8">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-primary" />
            <h3 className="font-display text-xl font-semibold">Your strengths</h3>
          </div>
          <ul className="mt-5 space-y-3">
            {result.strengths.map((s) => (
              <li key={s} className="flex items-start gap-3 text-sm">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass rounded-3xl p-8">
          <div className="flex items-center gap-2">
            <XCircle className="h-5 w-5 text-accent" />
            <h3 className="font-display text-xl font-semibold">Weak spots</h3>
          </div>
          <ul className="mt-5 space-y-3">
            {result.weaknesses.map((s) => (
              <li key={s} className="flex items-start gap-3 text-sm">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Recommendations */}
      <div className="glass rounded-3xl p-8">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-primary" />
          <h3 className="font-display text-xl font-semibold">What to do next</h3>
        </div>
        <ol className="mt-5 space-y-3">
          {result.recommendations.map((s, i) => (
            <li key={i} className="flex items-start gap-4 text-sm">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display text-xs font-semibold text-primary">
                {i + 1}
              </span>
              <span className="pt-1">{s}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex justify-center pt-4">
        <button
          onClick={onDownload}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-primary-foreground transition-all hover:glow-primary"
        >
          <Download className="h-4 w-4" />
          Download full PDF report
        </button>
      </div>

      <p className="pt-2 text-center text-xs text-muted-foreground">
        {result.generalCutoff !== null
          ? `General cutoff ${result.generalCutoff}${result.cutoffSourceYear ? ` is JAMB's ${result.cutoffSourceYear} submitted minimum for ${result.universityName}${result.cutoffSourceYear >= 2026 ? "" : " — confirm the current admission year"}` : ""}. Course cutoffs above are baseline estimates, not published departmental cutoffs.`
          : `No published general cutoff found for ${result.universityName} in official sources checked (JAMB 2026 national benchmark: 150+). Course cutoffs above are baseline estimates, not published departmental cutoffs.`}
        {result.formulaAssumed
          ? " Screening weights are assumed (50/30/20) for this university."
          : " Always confirm with the official brochure for the current admission year."}
      </p>
    </div>
  );
}

function CourseRow({ c }: { c: CoursePrediction }) {
  const color =
    c.verdict === "Very High"
      ? "text-primary"
      : c.verdict === "High"
        ? "text-primary"
        : c.verdict === "Moderate"
          ? "text-foreground"
          : "text-accent";

  return (
    <div className="rounded-2xl border border-border/60 bg-surface/40 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="font-display text-base font-semibold">{c.course}</div>
          <div className="text-xs text-muted-foreground">
            {c.faculty} • Cutoff {c.cutoff ?? "not published"} • {c.oLevelRequired}
          </div>
        </div>
        <div className="text-right">
          <div className="font-display text-2xl font-semibold text-gradient">
            {c.admissionChance}%
          </div>
          <div className={`text-xs font-medium ${color}`}>{c.verdict} chance</div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full border border-cyan-300/10 bg-white/[0.05]">
          <div
            className="bar-fill h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-500 shadow-[0_0_18px_rgba(34,211,238,0.7)]"
            style={{ "--bar-w": `${Math.min(100, Math.max(0, c.admissionChance))}%` } as React.CSSProperties}
          />
        </div>
        <div className="text-xs text-muted-foreground">Fit {c.fit}%</div>
      </div>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  unit,
  hint,
  accent,
  small,
  tilt,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  unit?: string;
  hint?: string;
  accent?: boolean;
  small?: boolean;
  tilt?: boolean;
}) {
  return (
    <div
      {...(tilt ? { "data-augur-tilt": "" } : {})}
      className={`glass relative h-full overflow-hidden rounded-3xl p-7 ${
        accent ? "ring-1 ring-primary/40 glow-primary" : ""
      }`}
    >
      <Icon className="h-5 w-5 text-primary" />
      <div className="mt-6 text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div
        className={`mt-2 font-display font-semibold leading-tight ${
          small ? "text-xl" : "text-5xl text-gradient"
        }`}
      >
        {value}
        {unit && <span className="text-2xl text-muted-foreground">{unit}</span>}
      </div>
      {hint && <div className="mt-3 text-sm text-muted-foreground">{hint}</div>}
    </div>
  );
}

// ============= PDF GENERATION =============
function generatePdf(input: PredictorInput, result: PredictorResult, uniList: University[] = UNIVERSITIES) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const heading = (text: string, size = 18) => {
    ensureSpace(size + 12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(20, 20, 50);
    doc.text(text, margin, y);
    y += size + 8;
  };

  const subheading = (text: string) => {
    ensureSpace(20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(60, 60, 100);
    doc.text(text, margin, y);
    y += 16;
  };

  const body = (text: string, size = 10) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(40, 40, 40);
    const lines = doc.splitTextToSize(text, pageW - margin * 2);
    lines.forEach((line: string) => {
      ensureSpace(size + 4);
      doc.text(line, margin, y);
      y += size + 4;
    });
  };

  const divider = () => {
    ensureSpace(14);
    doc.setDrawColor(200, 200, 220);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageW - margin, y);
    y += 12;
  };

  // ========== HEADER ==========
  doc.setFillColor(15, 23, 60);
  doc.rect(0, 0, pageW, 90, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text(`${result.universityName} — Course Predictor`, margin, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Personalised JAMB / Admission Report — Augur.edu", margin, 70);
  y = 120;

  // ========== INPUT SUMMARY ==========
  const uni = getUniversity(input.universityId, uniList);
  heading("Your Profile", 16);
  body(`University: ${uni.name} (${uni.shortName}) — ${uni.type}, ${uni.state} State`);
  body(`JAMB UTME Score: ${input.jambScore} / 400`);
  body(`Post-UTME / Screening Score: ${input.postUtmeScore} / 100`);
  body(`Subject Combination: ${input.subjectCombo.toUpperCase()}`);
  body(
    `Indigene status: ${input.isIndigene ? `${uni.state} State indigene` : "Non-indigene"}`,
  );
  body(`O'Level Grades: ${input.oLevelGrades.join(", ")}  (${result.oLevelPoints}/30 grade points)`);
  body(`Interests: ${input.interests.join(", ") || "None selected"}`);
  y += 6;
  divider();

  // ========== AGGREGATE ==========
  heading("Aggregate Screening Score", 16);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(36);
  doc.setTextColor(79, 70, 229);
  ensureSpace(46);
  doc.text(`${result.aggregateScore} / 100`, margin, y + 30);
  y += 44;
  body(
    `${uni.shortName} computes admission using a weighted formula: ${uni.formula.jamb}% JAMB + ${uni.formula.postUtme}% Post-UTME${uni.formula.oLevel > 0 ? ` + ${uni.formula.oLevel}% O'Level` : ""}.${uni.indigeneBonus > 0 ? ` ${uni.state} State indigenes typically benefit from cutoffs ~${uni.indigeneBonus} marks lower.` : ""}`,
  );
  body(
    uni.generalCutoff !== null
      ? `General cutoff: ${uni.generalCutoff}${uni.cutoffSource ? ` (JAMB ${uni.cutoffSource.year} submitted minimum${uni.cutoffSource.year >= 2026 ? "" : " — confirm the current admission year"})` : ""}.`
      : "General cutoff: not published in official sources checked (JAMB 2026 national benchmark: 150+).",
  );
  if (uni.formulaAssumed)
    body("Screening weights above are assumed (50/30/20) — no published weighting for this university was applied.");
  y += 4;
  divider();

  // ========== BREAKDOWN ==========
  heading("Score Breakdown", 16);
  result.breakdown.forEach((b) => {
    subheading(`${b.label}  —  ${b.value} / ${b.weight}`);
    body(b.detail);
    y += 2;
  });
  divider();

  // ========== TOP COURSES ==========
  heading("Top Recommended Courses", 16);
  if (result.topCourses.length === 0) {
    body("No eligible courses found for your subject combination.");
  }
  result.topCourses.forEach((c, i) => {
    ensureSpace(60);
    subheading(`${i + 1}.  ${c.course}  —  ${c.admissionChance}% (${c.verdict})`);
    body(`Faculty: ${c.faculty}`);
    body(`JAMB Cutoff: ${c.cutoff ?? "not published"}    •    O'Level Required: ${c.oLevelRequired}`);
    body(`Interest fit: ${c.fit}%`);
    y += 4;
  });
  divider();

  // ========== ALTERNATIVES ==========
  if (result.alternativeCourses.length) {
    heading("Backup / Change-of-Course Options", 16);
    result.alternativeCourses.forEach((c, i) => {
      ensureSpace(50);
      subheading(`${i + 1}.  ${c.course}  —  ${c.admissionChance}% (${c.verdict})`);
      body(`${c.faculty}  •  Cutoff ${c.cutoff ?? "not published"}  •  ${c.oLevelRequired}`);
      y += 2;
    });
    divider();
  }

  // ========== STRENGTHS ==========
  heading("Strengths", 14);
  result.strengths.forEach((s) => body(`•  ${s}`));
  y += 4;

  heading("Weak Spots", 14);
  result.weaknesses.forEach((s) => body(`•  ${s}`));
  y += 4;
  divider();

  // ========== RECOMMENDATIONS ==========
  heading("What to Do Next", 16);
  result.recommendations.forEach((s, i) => {
    body(`${i + 1}.  ${s}`);
  });

  // ========== FOOTER on every page ==========
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 160);
    doc.text(
      result.generalCutoff !== null
        ? `General cutoff ${result.generalCutoff}${result.cutoffSourceYear ? ` (JAMB ${result.cutoffSourceYear} submitted minimum)` : ""}. Course cutoffs are baseline estimates, not published departmental cutoffs. Confirm with the official ${uni.shortName} brochure.`
        : `No published general cutoff on file for ${uni.shortName} (JAMB 2026 national benchmark: 150+). Course cutoffs are baseline estimates, not published departmental cutoffs.`,
      margin,
      pageH - 24,
    );
    doc.text(`Page ${i} of ${pageCount}`, pageW - margin - 60, pageH - 24);
  }

  doc.save(`${uni.shortName}-Course-Prediction-${input.jambScore}.pdf`);
}
