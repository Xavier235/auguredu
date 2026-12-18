import { pageMeta, canonical, courseJsonLd } from "@/lib/seo";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { useAuth } from "@/hooks/use-auth";
import { useServerFn } from "@tanstack/react-start";
import { verifyLibraryRead } from "@/lib/library.functions";
import { generateCourseReading, type GeneratedReading } from "@/lib/library-ai.functions";
import { getLibraryItem } from "@/lib/library";
import { buildBuiltinReading } from "@/lib/library-readings";
import { getLibraryEntry, resolveEntry } from "@/lib/library-catalogue";
import { toast } from "sonner";
import { generateCourseFlashcards, summariseForAudio, type Flashcard } from "@/lib/academics.functions";
import { SpeakButton } from "@/components/voice";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Crown,
  Layers,
  Loader2,
  MessageCircle,
  Sparkles,
  Timer,
  Volume2,
} from "lucide-react";

export const Route = createFileRoute("/library/$itemId")({
  head: ({ params }) => {
    const curated = getLibraryItem(params.itemId);
    const entry = getLibraryEntry(params.itemId);
    const code = curated?.courseCode ?? entry?.code ?? "Course";
    const name = curated?.title ?? entry?.title ?? "Reading";
    const title = `${code} ${name} Notes | Augur.edu`.slice(0, 60);
    const description = (
      curated?.summary ??
      `Read full ${code} lecture notes for Nigerian universities, check your understanding and earn verified study XP.`
    ).slice(0, 155);
    const path = `/library/${params.itemId}`;
    return {
      meta: pageMeta({ title, description, path, type: "article" }),
      links: canonical(path),
      scripts: courseJsonLd({
        code,
        title: name,
        description,
        path,
        department: entry?.department ?? "Nigerian university course",
      }),
    };
  },

  component: LibraryReader,
});

function LibraryReader() {
  const { itemId } = useParams({ from: "/library/$itemId" });
  const entry = resolveEntry(itemId);
  // A catalogue slug may point at a hand-written reading; use it instead of asking the AI.
  const curated = getLibraryItem(itemId) ?? (entry?.curatedId ? getLibraryItem(entry.curatedId) : null);
  const { user } = useAuth();
  const verify = useServerFn(verifyLibraryRead);
  const buildReading = useServerFn(generateCourseReading);
  const buildCards = useServerFn(generateCourseFlashcards);
  const buildAudio = useServerFn(summariseForAudio);

  const [cards, setCards] = useState<Flashcard[] | null>(null);
  const [cardsLoading, setCardsLoading] = useState(false);
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  const [script, setScript] = useState<string>("");
  const [scriptLoading, setScriptLoading] = useState(false);

  const started = useRef(Date.now());
  const [seconds, setSeconds] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [generated, setGenerated] = useState<GeneratedReading | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [progress, setProgress] = useState(0);

  useEffect(() => {
    function onScroll() {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(h > 0 ? Math.min(100, Math.round((window.scrollY / h) * 100)) : 0);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [itemId, generated]);

  useEffect(() => {
    started.current = Date.now();
    setAnswers({});
    setResult(null);
    setGenerated(null);
    setCards(null);
    setScript(null);
    setFlipped({});
    setLoading(false);
    setLoadError(null);
    const t = setInterval(() => setSeconds(Math.round((Date.now() - started.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, [itemId]);


  if (!curated && !entry) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <main className="mx-auto max-w-2xl px-4 py-20 text-center">
          <h1 className="font-display text-2xl font-bold">Reading not found</h1>
          <Link to="/courses" className="mt-4 inline-block text-sm text-primary underline">
            Back to Course Notes
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const code = curated?.courseCode ?? entry!.code;
  const title = curated?.title ?? entry!.title;
  const department = curated?.department ?? entry!.department;
  const faculty = curated?.faculty ?? entry!.faculty;
  const level = curated?.level ?? entry!.level;
  const minutes = curated?.minutes ?? entry!.minutes;
  const xp = curated?.xp ?? entry!.xp;
  const premium = curated?.premium ?? false;
  const builtin = useMemo(
    () => (!curated && entry ? buildBuiltinReading(entry) : null),
    [entry, curated],
  );
  const summary = curated?.summary ?? generated?.summary ?? builtin?.summary ?? "";
  const sections = curated?.sections ?? generated?.sections ?? builtin?.sections ?? [];
  const quiz = curated?.quiz ?? generated?.quiz ?? builtin?.quiz ?? [];
  const displayKeyTerms = generated?.keyTerms ?? builtin?.keyTerms ?? [];
  const displayExamTips = generated?.examTips ?? builtin?.examTips ?? [];
  const verifyId = curated?.id ?? entry!.id;

  const allAnswered = quiz.length > 0 && quiz.every((_, i) => answers[i] !== undefined);

  const notesText = [summary, ...sections.map((s) => `${s.heading}\n${s.body}`)].join("\n\n");

  async function enhance() {
    if (!user) {
      toast.error("Sign in to write deeper notes with Augur AI. The built-in notes stay available.");
      return;
    }
    if (!entry) return;
    setLoading(true);
    setLoadError(null);
    try {
      const r = await buildReading({ data: { entryId: entry.id } });
      setGenerated(r as GeneratedReading);
    } catch {
      setLoadError(`The deeper ${entry.code} notes did not finish. The built-in notes remain available above.`);
    } finally {
      setLoading(false);
    }
  }

  async function makeCards() {
    if (!user) {
      toast.error("Sign in to build flashcards.");
      return;
    }
    setCardsLoading(true);
    try {
      const r = await buildCards({ data: { entryId: entry?.id ?? verifyId, notes: notesText.slice(0, 12000) } });
      setCards(r as Flashcard[]);
      setFlipped({});
      if (!(r as Flashcard[]).length) toast.error("No flashcards came back, please try again.");
    } catch (e: any) {
      toast.error(e?.message ?? "Could not build flashcards.");
    } finally {
      setCardsLoading(false);
    }
  }

  async function makeAudio() {
    if (!user) {
      toast.error("Sign in to build an audio summary.");
      return;
    }
    if (notesText.trim().length < 50) {
      toast.error("Open the notes first, then build the audio summary.");
      return;
    }
    setScriptLoading(true);
    try {
      const r = await buildAudio({ data: { text: notesText.slice(0, 15000), label: `${code} ${title}` } });
      setScript((r as { script: string }).script);
    } catch (e: any) {
      toast.error(e?.message ?? "Could not build the audio summary.");
    } finally {
      setScriptLoading(false);
    }
  }

  async function submit() {
    if (!user) {
      toast.error("Sign in to earn verified reading XP.");
      return;
    }
    setSubmitting(true);
    try {
      const correct = quiz.reduce((n, qz, i) => n + (answers[i] === qz.answer ? 1 : 0), 0);
      const r = await verify({
        data: { itemId: verifyId, secondsRead: seconds, correct, total: quiz.length },
      });
      setResult(r);
      if ((r as any).verified && (r as any).awarded > 0) {
        toast.success(`Verified, +${(r as any).awarded} XP added to your study plan.`);
      } else if ((r as any).verified) {
        toast.success("Verified. You already earned XP for this reading.");
      } else {
        toast.error((r as any).reason ?? "Not verified yet.");
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Could not verify this reading.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="fixed inset-x-0 top-0 z-50 h-1 bg-transparent">
        <div
          className="h-full bg-gradient-to-r from-primary to-accent transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="fixed bottom-4 right-4 z-40 rounded-full border border-border bg-background/90 px-3 py-1.5 text-[11px] font-medium shadow-lg backdrop-blur">
          {progress}% read · {Math.floor(seconds / 60)}m {seconds % 60}s
        </div>
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3 w-3" /> Course Notes
        </Link>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
            {code}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {department} · {level} level · {faculty}
          </span>
          {premium && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
              <Crown className="h-3 w-3" /> Pro material
            </span>
          )}
        </div>

        <h1 className="mt-3 font-display text-3xl font-bold leading-tight">{title}</h1>
        {summary && <p className="mt-2 text-sm text-muted-foreground">{summary}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" /> {minutes} min read
          </span>
          <span>
            Time on page: {Math.floor(seconds / 60)}m {seconds % 60}s
          </span>
          <span className="font-semibold text-primary">+{xp} XP when verified</span>
          <Link
            to="/chat"
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-accent/10"
          >
            <MessageCircle className="h-3 w-3" /> Ask Augur about {code}
          </Link>
        </div>

        {!curated && entry && (
          <div className="glass mt-6 rounded-2xl p-5">
            <h2 className="font-display text-lg font-semibold">Built-in notes</h2>
            <p className="mt-1 text-sm text-muted-foreground">These notes are ready instantly, signed in or out. If you are signed in, Augur AI can write a deeper version of this reading.</p>
            <button onClick={enhance} disabled={loading} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-60">
              {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              {loading ? "Writing deeper notes" : "Write deeper notes with Augur AI"}
            </button>
            {generated && (
              <p className="mt-2 text-xs text-muted-foreground">Showing the AI-enhanced version above; the built-in notes remain the fallback if generation fails.</p>
            )}
          </div>
        )}

        {loading && (
          <div className="glass mt-8 flex items-center gap-3 rounded-2xl p-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Augur is writing the {code} notes for you, this takes a few seconds.
          </div>
        )}

        {loadError && !loading && (
          <div className="glass mt-8 rounded-2xl p-6 text-center text-sm text-muted-foreground">
            <p>{loadError}</p>
            <button
              onClick={enhance}
              className="mt-4 rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground"
            >
              Retry
            </button>
          </div>
        )}

        {sections.length > 0 && (
          <article className="mt-8 space-y-7">
            {sections.map((s) => (
              <section key={s.heading}>
                <h2 className="font-display text-lg font-semibold">{s.heading}</h2>
                <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
              </section>
            ))}
          </article>
        )}

        {displayKeyTerms.length ? (
          <div className="glass mt-8 rounded-2xl p-6">
            <h2 className="font-display text-lg font-semibold">Key terms</h2>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              {displayKeyTerms.map((t) => (
                <div key={t.term} className="rounded-xl border border-border bg-background/50 p-3">
                  <dt className="text-sm font-semibold">{t.term}</dt>
                  <dd className="mt-1 text-xs text-muted-foreground">{t.meaning}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}

        {displayExamTips.length ? (
          <div className="glass mt-6 rounded-2xl p-6">
            <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold">
              <Sparkles className="h-4 w-4 text-primary" /> Exam tips
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {displayExamTips.map((t, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-primary">{i + 1}.</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {sections.length > 0 && (
          <div className="glass mt-6 rounded-2xl p-6">
            <h2 className="font-display text-lg font-semibold">Study tools for {code}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Turn these notes into flashcards, listen to a spoken summary, or sit a timed test on this course.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                onClick={makeCards}
                disabled={cardsLoading}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-60"
              >
                {cardsLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Layers className="h-3 w-3" />}
                {cardsLoading ? "Building cards" : "Smart flashcards"}
              </button>
              <button
                onClick={makeAudio}
                disabled={scriptLoading}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-1.5 text-xs font-semibold hover:bg-accent/10 disabled:opacity-60"
              >
                {scriptLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Volume2 className="h-3 w-3" />}
                {scriptLoading ? "Writing summary" : "Audio summary"}
              </button>
              <Link
                to="/exam"
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-1.5 text-xs font-semibold hover:bg-accent/10"
              >
                <Timer className="h-3 w-3" /> Practise CBT
              </Link>
            </div>

            {script && (
              <div className="mt-4 rounded-xl border border-border bg-background/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Spoken summary</h3>
                  <SpeakButton text={script} label="Play the audio summary" />
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{script}</p>
              </div>
            )}

            {cards && cards.length > 0 && (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {cards.map((c, i) => (
                  <button
                    key={i}
                    onClick={() => setFlipped((f) => ({ ...f, [i]: !f[i] }))}
                    className="rounded-xl border border-border bg-background/50 p-4 text-left transition-colors hover:border-primary/50"
                  >
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      {flipped[i] ? "Answer" : `Card ${i + 1}`}
                    </span>
                    <p className="mt-1 text-sm leading-relaxed">{flipped[i] ? c.a : c.q}</p>
                    <span className="mt-2 block text-[10px] text-primary">
                      {flipped[i] ? "Tap to see the question" : "Tap to reveal"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {quiz.length > 0 && (
          <div className="glass mt-10 rounded-2xl p-6">
            <h2 className="font-display text-lg font-semibold">Comprehension check</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Score at least 67% after genuinely reading to verify this material in your study plan.
            </p>

            <div className="mt-5 space-y-5">
              {quiz.map((qz, i) => (
                <div key={i}>
                  <div className="text-sm font-medium">
                    {i + 1}. {qz.q}
                  </div>
                  <div className="mt-2 grid gap-2">
                    {qz.options.map((opt, oi) => {
                      const selected = answers[i] === oi;
                      const reveal = !!result;
                      const isRight = oi === qz.answer;
                      return (
                        <button
                          key={oi}
                          onClick={() => !result && setAnswers((a) => ({ ...a, [i]: oi }))}
                          className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                            reveal && isRight
                              ? "border-emerald-500/50 bg-emerald-500/10"
                              : selected
                                ? "border-primary bg-primary/10"
                                : "border-border bg-background/60 hover:bg-accent/10"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {result && (qz as { explanation?: string }).explanation ? (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      <span className="font-medium text-foreground">Why: </span>
                      {(qz as { explanation?: string }).explanation}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>

            {result ? (
              <div
                className={`mt-6 rounded-xl border px-4 py-3 text-sm ${
                  result.verified
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-300"
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4" /> Score {result.scorePct}%
                  {result.verified ? ", reading verified" : ", not verified yet"}
                </div>
                {!result.verified && result.reason && <div className="mt-1 text-xs">{result.reason}</div>}
                <div className="mt-3 flex gap-2">
                  <Link
                    to="/study-plan"
                    className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
                  >
                    Go to study plan
                  </Link>
                  {!result.verified && (
                    <button
                      onClick={() => {
                        setResult(null);
                        setAnswers({});
                      }}
                      className="rounded-full border border-border px-4 py-1.5 text-xs font-semibold"
                    >
                      Try again
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <button
                onClick={submit}
                disabled={!allAnswered || submitting}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Verify my reading
              </button>
            )}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
