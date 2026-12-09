import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { augurAssist } from "@/lib/assist.functions";
import { useAuth } from "@/hooks/use-auth";
import { useReplyStyle, ReplyStylePicker } from "@/hooks/use-reply-style";
import { MessageCircle, X, Send, Loader2, GraduationCap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { resolveAvatarUrl } from "@/lib/avatar";

type Turn = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "What should I do on this page?",
  "Give me a quick plan for today",
  "Explain a topic I keep failing",
  "Help me boost my JAMB score",
  "How do I improve my CGPA?",
];

const QUICK_ACTIONS = [
  { label: "Run predictor", href: "/predictor" },
  { label: "Free quiz", href: "/quiz" },
  { label: "CGPA forecast", href: "/cgpa" },
  { label: "Study plan", href: "/study-plan" },
];

// Offline fallback so the buddy still helps guests / when AI is unreachable.
const OFFLINE_KB: { keys: string[]; answer: string }[] = [
  {
    keys: ["jamb", "admission", "predictor", "cutoff", "unilag", "lasu"],
    answer: "For JAMB admission: pick your target university in the Predictor, enter your JAMB + Post-UTME + O'Level, and check your aggregate. General cutoff is usually 180-200, but competitive courses (Medicine, Law, Engineering) sit higher. Use the Predictor to see your real chances per course before you choose.",
  },
  {
    keys: ["cgpa", "gpa", "university", "semester"],
    answer: "For CGPA: enter each course's CA (/30) + Exam (/70). Aim to bank 60+ total per course for an A. Your biggest lever is exam prep — past-question drills in the Quiz and a weekly study plan beat cramming the night before.",
  },
  {
    keys: ["plan", "study", "timetable", "today"],
    answer: "Quick plan for today: 2 focused 50-min blocks on your weakest subject, 10 past questions in the Quiz, then 20 mins reviewing mistakes. Sleep 7-8h — it directly feeds memory consolidation.",
  },
  {
    keys: ["english", "grammar", "waec", "neco"],
    answer: "For WAEC/NECO English & comprehension: read the passage twice, underline keywords, answer with complete sentences, and keep a vocab list. The Quiz bank has synonym/antonym/concord drills to build this fast.",
  },
  {
    keys: ["math", "physics", "algebra", "calculate"],
    answer: "For Maths/Physics: write the formula first, substitute carefully, then box your answer. Practice one topic at a time with worked steps — the Quiz gives instant explanations for every question.",
  },
];

function offlineAnswer(q: string): string {
  const s = q.toLowerCase();
  for (const item of OFFLINE_KB) if (item.keys.some(k => s.includes(k))) return item.answer;
  return "I can help with JAMB admission chances, CGPA forecasting, WAEC/NECO prep and study planning. Try: \u201cHelp me boost my JAMB score\u201d or \u201cHow do I improve my CGPA?\u201d — or open the Predictor/Quiz for instant results.";
}

function predictorContext(): string {
  try {
    const raw = localStorage.getItem("auguredu_prediction_history_v1");
    if (!raw) return "";
    const arr = JSON.parse(raw);
    const last = arr?.[0];
    if (!last?.result) return "";
    const top = last.result.topCourses?.[0];
    return ` Their last prediction: ${last.result.universityName}, aggregate ${last.result.aggregateScore}/100${top ? `, best fit ${top.course} (${top.admissionChance}%)` : ""}.`;
  } catch { return ""; }
}

export function AugurBubble() {
  const { location } = useRouterState();
  const { user } = useAuth();
  const [avatarSrc, setAvatarSrc] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const assist = useServerFn(augurAssist);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [style, setStyle] = useReplyStyle();
  const endRef = useRef<HTMLDivElement | null>(null);
  const POS_KEY = "auguredu_augur_bubble_pos";
  const FAB = 56;
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ id: number; startX: number; startY: number; ox: number; oy: number; moved: boolean } | null>(null);
  const fabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!user) { setAvatarSrc(null); setAvatarBroken(false); return; }
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.from("profiles").select("avatar_url").eq("id", user.id).maybeSingle();
        const raw = (data as any)?.avatar_url as string | null;
        if (!raw) return;
        const url = await resolveAvatarUrl(raw);
        if (alive && url) setAvatarSrc(url);
      } catch {}
    })();
    return () => { alive = false; };
  }, [user?.id]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(POS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.x === "number" && typeof parsed?.y === "number") setPos(parsed);
      }
    } catch {}
  }, []);

  function clampPos(x: number, y: number) {
    const vw = window.innerWidth, vh = window.innerHeight;
    return { x: Math.min(Math.max(x, 8), Math.max(8, vw - FAB - 8)), y: Math.min(Math.max(y, 8), Math.max(8, vh - FAB - 8)) };
  }

  function onFabPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const rect = fabRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, ox: rect.left, oy: rect.top, moved: false };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  function onFabPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    setPos(clampPos(d.ox + dx, d.oy + dy));
  }

  function onFabPointerUp(e: React.PointerEvent<HTMLButtonElement>) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    if (d.moved) {
      try { localStorage.setItem(POS_KEY, JSON.stringify(pos ?? clampPos(d.ox + (e.clientX - d.startX), d.oy + (e.clientY - d.startY)))); } catch {}
    }
    dragRef.current = null;
  }

  function toggleBubble() {
    if (dragRef.current?.moved) return;
    setOpen((v) => !v);
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [turns.length, busy]);

  // The full chat page already is Augur, so the bubble steps aside there.
  // Also step aside on full-screen Campus threads: the floating button
  // sits over the message send button there and eats the taps.
  if (location.pathname.startsWith("/chat") || location.pathname.startsWith("/campus/chat")) return null;
  const isQuiz = location.pathname.startsWith("/quiz");
  const isPredictor = location.pathname.startsWith("/predictor");

  async function send(message: string) {
    const q = message.trim();
    if (!q || busy) return;
    const history = turns.slice(-8);
    setTurns((t) => [...t, { role: "user", content: q }]);
    setText("");
    setBusy(true);
    if (!user) {
      setTurns((t) => [...t, { role: "assistant", content: offlineAnswer(q) + " (Sign in for personalised AI help.)" }]);
      setBusy(false);
      return;
    }
    try {
      const ctx = predictorContext();
      const res = await assist({ data: { message: q + ctx, page: location.pathname, history, style } });
      setTurns((t) => [...t, { role: "assistant", content: (res as any).answer }]);
    } catch (e: any) {
      setTurns((t) => [
        ...t,
        { role: "assistant", content: e?.message ?? "Augur could not answer just now. Please try again." },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {open && (
        <div
          style={pos ? { left: Math.min(Math.max(pos.x + FAB / 2 - 176, 16), Math.max(16, window.innerWidth - 368)), bottom: window.innerHeight - pos.y + 12 } : undefined}
          className="fixed bottom-24 right-4 z-50 flex max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-border bg-card/95 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              {avatarSrc && !avatarBroken ? (
                <img src={avatarSrc} alt="" onError={() => setAvatarBroken(true)} className="h-7 w-7 rounded-xl object-cover" />
              ) : (
                <img src="/icon-512.png" alt="" className="h-7 w-7 rounded-xl object-cover" />
              )}
              <div>
                <div className="text-sm font-semibold leading-none">Ask Augur</div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">Here on every page</div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close Augur" className="rounded-full p-1 hover:bg-muted">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {turns.length === 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Stuck on anything? Ask right here, no need to leave the page.
                </p>
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="block w-full rounded-xl border border-border bg-background/60 px-3 py-2 text-left text-xs hover:border-primary"
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : (
              turns.map((t, i) => (
                <div key={i} className={t.role === "user" ? "flex justify-end" : ""}>
                  <div
                    className={
                      t.role === "user"
                        ? "max-w-[85%] break-words [overflow-wrap:anywhere] rounded-2xl bg-primary px-3 py-2 text-xs text-primary-foreground"
                        : "whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-xs leading-relaxed text-foreground"
                    }
                  >
                    {t.content}
                  </div>
                </div>
              ))
            )}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> Augur is thinking
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-border p-3">
            <div className="mb-2"><ReplyStylePicker value={style} onChange={setStyle} /></div>
            <div className="flex items-center gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(text);
                  }
                }}
                placeholder="Ask Augur anything"
                className="min-w-0 flex-1 rounded-full border border-border bg-background/60 px-3 py-2 text-xs outline-none focus:border-primary"
              />
              <button
                onClick={() => send(text)}
                disabled={busy || !text.trim()}
                aria-label="Send to Augur"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_ACTIONS.map(a => (
                <Link key={a.href} to={a.href} className="inline-flex min-h-[44px] items-center rounded-full border border-border px-3 py-1 text-[10px] text-muted-foreground hover:border-primary hover:text-primary">{a.label}</Link>
              ))}
            </div>
            <p className="mt-2 text-center text-[10px] text-muted-foreground">{isQuiz ? "Tip: finish the quiz for your score, then ask Augur about any explanation." : isPredictor ? "Tip: after your result, ask me how to improve your chances." : "Augur AI study buddy · offline tips always on"}</p>
          </div>
        </div>
      )}

      <button
        ref={fabRef}
        onPointerDown={onFabPointerDown}
        onPointerMove={onFabPointerMove}
        onPointerUp={onFabPointerUp}
        onClick={toggleBubble}
        style={pos ? { left: pos.x, top: pos.y } : undefined}
        aria-label={open ? "Hide Augur" : "Ask Augur — drag to move"}
        title="Drag to move"
        className="fixed bottom-5 right-4 z-50 inline-flex h-14 w-14 shrink-0 cursor-grab items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-accent text-primary-foreground shadow-xl transition-transform hover:scale-105 active:cursor-grabbing touch-none select-none"
      >
        {open ? <X className="h-5 w-5" /> : avatarSrc && !avatarBroken ? (
          <img src={avatarSrc} alt="Your profile photo" onError={() => setAvatarBroken(true)} className="h-14 w-14 rounded-full object-cover" />
        ) : (
          <img src="/icon-512.png" alt="Augur app icon" className="h-14 w-14 rounded-full object-cover" />
        )}
      </button>
    </>
  );
}
