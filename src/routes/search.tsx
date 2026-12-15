import { pageMeta, canonical } from "@/lib/seo";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageHero } from "@/components/page-hero";
import { Search, ArrowRight, X, BookOpen, User, Building2, Wrench, Home, Globe, Loader2, Plus, Check } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { UNIVERSITIES } from "@/lib/predictor";
import { COURSE_SOURCE } from "@/data/courseSource";
import {
  addDynamicUniversity,
  addDynamicCourse,
  courseFromCandidate,
  loadDynamicCourses,
  loadDynamicUniversities,
  universityFromCandidate,
  type SourcedCourse,
  type SourcedUniversity,
} from "@/lib/dynamic-catalog";
import { searchCatalogOnline, type CatalogCandidate } from "@/lib/course-source.functions";
import { supabase } from "@/integrations/supabase/client";

const searchSchema = z.object({
  q: z.string().optional().default(""),
  cat: z.enum(["all", "tools", "courses", "professors", "universities"]).optional().default("all"),
});

export const Route = createFileRoute("/search")({
  validateSearch: searchSchema,
  head: ({ match }) => ({
    meta: pageMeta({
      title: match.search.q ? `Search: ${match.search.q} | Augur.edu` : "Search Courses & Tools | Augur.edu",
      description:
        "Search Augur for study tools, Nigerian universities, courses and professors — sourcing missing items online instantly.",
      path: "/search",
    }),
    links: canonical("/search"),
  }),

  component: SearchPage,
});

type Category = "tools" | "courses" | "professors" | "universities";
type Entry = {
  to: string;
  search?: Record<string, string>;
  title: string;
  desc: string;
  keywords: string[];
  category: Category;
  sourced?: boolean;
};

const CATEGORY_META: Record<Category, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  tools: { label: "Tools", icon: Wrench },
  courses: { label: "Courses", icon: BookOpen },
  professors: { label: "Professors", icon: User },
  universities: { label: "Universities", icon: Building2 },
};

const TOOLS: Entry[] = [
  { to: "/", title: "Home", desc: "Augur.edu overview and getting started.", keywords: ["home", "landing"], category: "tools" },
  { to: "/predictor", title: "JAMB Predictor", desc: "Predict admission chances from JAMB, Post-UTME and O-Level scores.", keywords: ["jamb", "utme", "admission", "predict", "aggregate"], category: "tools" },
  { to: "/cgpa", title: "CGPA Forecaster", desc: "Project semester GPA and cumulative CGPA.", keywords: ["cgpa", "gpa", "grade", "calculator", "matric"], category: "tools" },
  { to: "/study-plan", title: "Study Plan", desc: "Personalised study roadmap for your target course.", keywords: ["study", "plan", "schedule", "revision"], category: "tools" },
  { to: "/chat", title: "Augur AI Chat", desc: "AI study buddy, PDF flashcards and read-to-earn XP.", keywords: ["chat", "ai", "flashcards", "pdf", "xp"], category: "tools" },
  { to: "/profile", title: "My Profile", desc: "Saved predictions, XP and level.", keywords: ["profile", "account", "stats"], category: "tools" },
  { to: "/settings", title: "Settings", desc: "Password, sign out and account management.", keywords: ["settings", "password", "signout"], category: "tools" },
  { to: "/how-it-works", title: "How it works", desc: "How Augur builds its predictions.", keywords: ["how", "faq", "about"], category: "tools" },
  { to: "/auth", title: "Sign in", desc: "Sign in or create an Augur account.", keywords: ["auth", "login", "signup"], category: "tools" },
];

const PROFESSORS: Entry[] = [
  ["Prof. A. Okafor", "Computer Science, UNILAG", "Algorithms & complexity"],
  ["Dr. Chinwe Adeyemi", "Mathematics, UI", "Numerical analysis"],
  ["Prof. Musa Ibrahim", "Physics, ABU", "Solid-state physics"],
  ["Dr. Bola Ajayi", "Economics, OAU", "Development economics"],
  ["Prof. Ngozi Eze", "Law, UNN", "Constitutional law"],
  ["Dr. Segun Balogun", "Electrical Eng., LASU", "Power systems"],
  ["Prof. Halima Yusuf", "Medicine, ABU", "Public health"],
  ["Dr. Emeka Nwosu", "Chemistry, UNIBEN", "Organic chemistry"],
].map(([name, dept, focus]) => ({
  to: "/chat" as const,
  title: name,
  desc: `${dept} · ${focus}`,
  keywords: [name.toLowerCase(), dept.toLowerCase(), focus.toLowerCase()],
  category: "professors" as const,
}));

function staticUniversityEntries(): Entry[] {
  return UNIVERSITIES.map((u) => ({
    to: "/predictor",
    search: { universityId: u.id },
    title: `${u.name} (${u.shortName})`,
    desc: `${u.type} · ${u.state}`,
    keywords: [u.id, u.name.toLowerCase(), u.shortName.toLowerCase(), u.state.toLowerCase(), u.type.toLowerCase()],
    category: "universities" as const,
  }));
}

function staticCourseEntries(): Entry[] {
  return COURSE_SOURCE.map((c) => ({
    to: "/courses",
    search: { q: c.code },
    title: `${c.code} — ${c.title}`,
    desc: `${c.department} · ${c.level} level · Sem ${c.semester} · ${c.summary}`,
    keywords: [c.code.toLowerCase(), c.code.replace(" ", "").toLowerCase(), c.title.toLowerCase(), c.department.toLowerCase(), c.summary.toLowerCase()],
    category: "courses" as const,
  }));
}

function dynamicUniversityEntries(list: SourcedUniversity[]): Entry[] {
  return list.map((u) => ({
    to: "/predictor",
    search: { universityId: u.id },
    title: `${u.name} (${u.shortName})`,
    desc: `Sourced online · ${u.type} · ${u.state} · ${u.sourceName}`,
    keywords: [u.id, u.name.toLowerCase(), u.shortName.toLowerCase(), u.state.toLowerCase(), u.type.toLowerCase(), "sourced", u.sourceName.toLowerCase()],
    category: "universities" as const,
    sourced: true,
  }));
}

function dynamicCourseEntries(list: SourcedCourse[]): Entry[] {
  return list.map((c) => ({
    to: "/courses",
    search: { q: c.code },
    title: `${c.code} — ${c.title}`,
    desc: `Sourced online · ${c.department} · ${c.level} level · Sem ${c.semester}`,
    keywords: [c.code.toLowerCase(), c.title.toLowerCase(), c.department.toLowerCase(), "sourced", c.sourceName.toLowerCase()],
    category: "courses" as const,
    sourced: true,
  }));
}

function scoreEntry(e: Entry, query: string): number {
  const hay = `${e.title} ${e.desc} ${e.keywords.join(" ")}`.toLowerCase();
  let score = 0;
  for (const term of query.split(/\s+/)) {
    if (!term) continue;
    if (hay.includes(term)) score += term.length;
    if (e.title.toLowerCase().includes(term)) score += 4;
    if (e.title.toLowerCase().startsWith(term)) score += 3;
  }
  return score;
}

function persistUniversity(e: SourcedUniversity) {
  try {
    (supabase.from("sourced_universities" as any).insert({
      id: e.id, name: e.name, short_name: e.shortName, type: e.type, state: e.state,
      source_name: e.sourceName, source_url: e.sourceUrl, source_title: e.sourceTitle, source_snippet: e.sourceSnippet,
    } as any) as any).then(() => {}).catch(() => {});
  } catch { /* localStorage fallback keeps it usable */ }
}

function persistCourse(e: SourcedCourse) {
  try {
    (supabase.from("sourced_courses" as any).insert({
      id: e.id, code: e.code, title: e.title, department: e.department, level: e.level, semester: e.semester,
      summary: e.summary, notes_url: e.notesUrl, source_name: e.sourceName, source_title: e.sourceTitle, source_snippet: e.sourceSnippet,
    } as any) as any).then(() => {}).catch(() => {});
  } catch { /* localStorage fallback keeps it usable */ }
}

function SearchPage() {
  const { q, cat } = Route.useSearch();
  const navigate = useNavigate();
  const catalogSearch = useServerFn(searchCatalogOnline);
  const [value, setValue] = useState(q ?? "");
  const [focused, setFocused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [dynamicUnis, setDynamicUnis] = useState<SourcedUniversity[]>([]);
  const [dynamicCoursesState, setDynamicCoursesState] = useState<SourcedCourse[]>([]);
  const [onlineKind, setOnlineKind] = useState<"university" | "course" | null>(null);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineCandidates, setOnlineCandidates] = useState<CatalogCandidate[]>([]);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [addedMsg, setAddedMsg] = useState<string | null>(null);
  const [addedKind, setAddedKind] = useState<"university" | "course" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDynamicUnis(loadDynamicUniversities());
    setDynamicCoursesState(loadDynamicCourses());
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      if ((value ?? "") !== (q ?? "")) {
        navigate({ to: "/search", search: { q: value.trim(), cat }, replace: true });
      }
    }, 200);
    return () => clearTimeout(t);
  }, [value]);

  useEffect(() => {
    if ((q ?? "") !== value) setValue(q ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const INDEX = useMemo<Entry[]>(() => [
    ...TOOLS,
    ...staticUniversityEntries(),
    ...dynamicUniversityEntries(dynamicUnis),
    ...staticCourseEntries(),
    ...dynamicCourseEntries(dynamicCoursesState),
    ...PROFESSORS,
  ], [dynamicUnis, dynamicCoursesState]);

  const filtered = useMemo(() => {
    const query = value.trim().toLowerCase();
    const pool = cat === "all" ? INDEX : INDEX.filter((e) => e.category === cat);
    if (!query) return pool.slice(0, 12).map((e) => ({ ...e, score: 1 }));
    return pool
      .map((e) => ({ ...e, score: scoreEntry(e, query) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score);
  }, [value, cat, INDEX]);

  const suggestions = filtered.slice(0, 8);
  useEffect(() => setActiveIdx(0), [value, cat]);

  function selectSuggestion(e: Entry) {
    if (e.search) navigate({ to: e.to as any, search: e.search as any });
    else navigate({ to: e.to as any });
  }

  function onKey(ev: React.KeyboardEvent) {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (ev.key === "Enter") {
      if (suggestions[activeIdx]) {
        ev.preventDefault();
        selectSuggestion(suggestions[activeIdx]);
      }
    } else if (ev.key === "Escape") {
      setFocused(false);
    }
  }

  async function sourceOnline(kind: "university" | "course") {
    const query = value.trim();
    if (query.length < 2) return;
    setOnlineKind(kind);
    setOnlineLoading(true);
    setOnlineError(null);
    setOnlineCandidates([]);
    setAddedMsg(null);
    try {
      const r: any = await catalogSearch({ data: { query, kind } });
      const list = (r.candidates ?? []).filter((c: any) => c.kind === kind || kind === "both") as CatalogCandidate[];
      setOnlineCandidates(list);
      if (!list.length) setOnlineError("No public candidates found for that query. Try the full official name or course code (e.g. CSC 101).");
    } catch {
      setOnlineError("Online sourcing is unavailable right now. Check your connection and try again.");
    } finally {
      setOnlineLoading(false);
    }
  }

  function addCandidate(c: CatalogCandidate) {
    const query = value.trim();
    if (c.kind === "university") {
      const entry = universityFromCandidate({ title: c.title, url: c.url, sourceName: c.sourceName, snippet: c.snippet }, query);
      const next = addDynamicUniversity(entry);
      setDynamicUnis(next);
      persistUniversity(entry);
      setAddedKind("university");
      setAddedMsg(`${entry.name} added — open it in the Predictor below.`);
      setOnlineCandidates((prev) => prev.filter((x) => x.url !== c.url));
    } else {
      const entry = courseFromCandidate({ title: c.title, url: c.url, sourceName: c.sourceName, snippet: c.snippet }, query);
      const next = addDynamicCourse(entry);
      setDynamicCoursesState(next);
      persistCourse(entry);
      setAddedKind("course");
      setAddedMsg(`${entry.code} — ${entry.title} added — open it in Courses below.`);
      setOnlineCandidates((prev) => prev.filter((x) => x.url !== c.url));
    }
  }

  const CATS: Array<{ id: "all" | Category; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "all", label: "All", icon: Home },
    { id: "tools", label: "Tools", icon: Wrench },
    { id: "courses", label: "Courses", icon: BookOpen },
    { id: "professors", label: "Professors", icon: User },
    { id: "universities", label: "Universities", icon: Building2 },
  ];

  const query = value.trim();
  const hasUni = filtered.some((f) => f.category === "universities");
  const hasCourse = filtered.some((f) => f.category === "courses");
  const showSourcePanel = query.length >= 2;

  return (
    <div className="bg-grid min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 sm:px-6 py-16">
        <PageHero
          align="left"
          eyebrow="Explore Augur"
          title={<>Search Augur</>}
          lede={<>Live autocomplete — tools, Nigerian universities, courses and professors. If it is not on Augur yet, source it online and add it instantly. Share URLs like{" "}<code className="rounded bg-muted px-1.5 py-0.5 text-xs">/search?q=csc%20201</code>.</>}
        />

        <div className="relative mt-8">
          <div className="flex items-center gap-2 rounded-full border border-border bg-background/60 px-4 py-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input aria-label="Search Augur"
              ref={inputRef}
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 150)}
              onKeyDown={onKey}
              placeholder="Try 'CSC 201', 'UNILAG', 'University of Ibadan' or 'jamb'…"
              className="flex-1 bg-transparent py-2 text-sm outline-none"
              aria-autocomplete="list"
              aria-expanded={focused}
            />
            {value && (
              <button
                onClick={() => {
                  setValue("");
                  inputRef.current?.focus();
                }}
                className="augur-dissolve-in rounded-full p-1 text-muted-foreground hover:bg-muted"
                aria-label="Clear"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {focused && suggestions.length > 0 && (
            <ul className="absolute left-0 right-0 top-full z-30 mt-2 max-h-96 overflow-auto rounded-2xl border border-border bg-popover/95 p-1.5 shadow-xl backdrop-blur">
              {suggestions.map((s, i) => {
                const Icon = CATEGORY_META[s.category].icon;
                const active = i === activeIdx;
                return (
                  <li key={`${s.to}-${s.title}`}>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => selectSuggestion(s)}
                      onMouseEnter={() => setActiveIdx(i)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${
                        active ? "bg-primary/15 text-foreground" : "hover:bg-muted"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{s.title}</div>
                        <div className="truncate text-xs text-muted-foreground">{s.desc}</div>
                      </div>
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                        {CATEGORY_META[s.category].label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {CATS.map((c) => {
            const active = cat === c.id;
            return (
              <button
                key={c.id}
                onClick={() =>
                  navigate({ to: "/search", search: { q: value.trim(), cat: c.id }, replace: true })
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
                }`}
              >
                <c.icon className="h-3.5 w-3.5" />
                {c.label}
              </button>
            );
          })}
        </div>

        <section className="mt-10">
          {value.trim() ? (
            <>
              {filtered.length > 0 ? (
                <>
                  <p className="mb-4 text-sm text-muted-foreground">
                    {filtered.length} result{filtered.length === 1 ? "" : "s"} for{" "}
                    <span className="font-medium text-foreground">"{value.trim()}"</span>
                    {cat !== "all" && (
                      <>
                        {" "}in <span className="font-medium text-foreground">{CATEGORY_META[cat as Category].label}</span>
                      </>
                    )}
                  </p>
                  <ul className="space-y-3">
                    {filtered.map((r) => {
                      const Icon = CATEGORY_META[r.category].icon;
                      return (
                        <li key={`${r.to}-${r.title}`}>
                          <Link
                            to={r.to as any}
                            search={r.search as any}
                            className="group flex items-start justify-between gap-4 rounded-2xl border border-border/60 bg-card/40 p-5 transition-all hover:border-primary/40 hover:bg-card/70"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                              <div className="min-w-0">
                                <div className="font-semibold group-hover:text-primary">{r.title}</div>
                                <div className="mt-1 text-sm text-muted-foreground">{r.desc}</div>
                                <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground/70">
                                  <span>{CATEGORY_META[r.category].label}</span>
                                  {r.sourced && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">Sourced online</span>}
                                </div>
                              </div>
                            </div>
                            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <div className="rounded-2xl border border-border/60 bg-card/40 p-8 text-center">
                  <p className="text-sm text-muted-foreground">
                    No results for <span className="font-medium text-foreground">"{value.trim()}"</span>. Try
                    "jamb", "csc", "unilag" or "prof" — or source it online below.
                  </p>
                </div>
              )}

              {showSourcePanel && (
                <div className="mt-8 rounded-2xl border border-primary/25 bg-primary/5 p-6">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-primary" />
                    <h2 className="font-display text-lg font-semibold">Not on Augur yet?</h2>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {(!hasUni || !hasCourse)
                      ? "Augur can source it from the public web. Tap below and pick a candidate — it becomes instantly available in Search, Predictor and Courses."
                      : "Still want to add another university or course from the web? Source it below."}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      onClick={() => sourceOnline("university")}
                      disabled={onlineLoading}
                      className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-4 py-2 text-sm font-medium disabled:opacity-50"
                    >
                      {onlineLoading && onlineKind === "university" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Building2 className="h-4 w-4" />}
                      Find university online
                    </button>
                    <button
                      onClick={() => sourceOnline("course")}
                      disabled={onlineLoading}
                      className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-4 py-2 text-sm font-medium disabled:opacity-50"
                    >
                      {onlineLoading && onlineKind === "course" ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}
                      Find course online
                    </button>
                  </div>

                  {onlineLoading && (
                    <p className="mt-4 text-sm text-muted-foreground">Searching public sources…</p>
                  )}
                  {onlineError && !onlineLoading && (
                    <p className="mt-4 text-sm text-amber-300">{onlineError}</p>
                  )}

                  {onlineCandidates.length > 0 && (
                    <ul className="mt-5 space-y-3">
                      {onlineCandidates.map((c, idx) => (
                        <li key={`${c.url}-${idx}`} className="rounded-xl border border-border/60 bg-card/60 p-4">
                          <div className="font-medium text-sm">{c.title}</div>
                          <div className="mt-1 text-xs text-muted-foreground">{c.sourceName}</div>
                          {c.snippet && <p className="mt-2 text-sm text-muted-foreground">{c.snippet}</p>}
                          <div className="mt-3 flex flex-wrap gap-2">
                            <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted">
                              View source
                            </a>
                            <button
                              onClick={() => addCandidate(c)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add to Augur
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {addedMsg && (
                    <div className="mt-5 rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-4 text-sm">
                      <span className="inline-flex items-center gap-2">
                        <Check className="h-4 w-4 text-emerald-300" /> {addedMsg}
                      </span>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {addedKind === "university" && (
                          <Link to="/predictor" className="rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted">
                            Open Predictor
                          </Link>
                        )}
                        {addedKind === "course" && (
                          <Link to="/courses" className="rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted">
                            Open Courses
                          </Link>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div>
              <p className="mb-4 text-sm text-muted-foreground">Popular right now</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {TOOLS.slice(0, 6).map((r) => (
                  <Link
                    key={r.to}
                    to={r.to}
                    className="rounded-xl border border-border/60 bg-card/40 p-4 text-sm hover:border-primary/40"
                  >
                    <div className="font-medium">{r.title}</div>
                    <div className="text-xs text-muted-foreground">{r.desc}</div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
