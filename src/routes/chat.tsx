import { useReplyStyle, ReplyStylePicker } from "@/hooks/use-reply-style";
import { remixAndRemember, signatureOf, setLastSignature } from "@/lib/retry-remix";
import { pageMeta, canonical, serviceJsonLd } from "@/lib/seo";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import {
  listThreads,
  createThread,
  deleteThread,
  listMessages,
  sendChatMessage,
  editChatMessage,
  generateFlashcardsFromAttachment,
  summariseAttachment,
  getMyUsage,
  getMyProfileBadges,
  FREE_CHAT_LIMIT,
} from "@/lib/chat.functions";
import { cleanAugurText } from "@/lib/text-clean";
// libraries.dev thinking-orbs (MIT, Jakub Antalik): dotted thought-orb while
// Augur AI answers. Lazy so only the chat route pays for it; static frame
// under prefers-reduced-motion (handled inside the package).
const ThinkingOrbLazy = lazy(() =>
  import("thinking-orbs").then((m) => ({ default: m.ThinkingOrb })),
);
import { friendlyAiErrorMessage, isRetryableAiError } from "@/lib/ai-retry";
import { looksOffline, OFFLINE_UPLOAD_MESSAGE } from "@/lib/input-guards";
import { MicButton, SpeakButton } from "@/components/voice";
import { staggeredDelayMs } from "@/components/staggered-fade";
import { CitationMaker } from "@/components/citation-maker";
import { ThesisSync } from "@/components/thesis-sync";
import { CodeChecker } from "@/components/code-checker";
import { SeminarGenerator } from "@/components/seminar-generator";
import { LectureRecorder } from "@/components/lecture-recorder";
import {
  Send,
  Plus,
  Trash2,
  Sparkles,
  Paperclip,
  Loader2,
  FileText,
  FileDown,
  GraduationCap,
  ImageIcon,
  Lock,
  Menu,
  BrainCircuit,
  X,
  Globe,
  Copy,
  Check,
  Zap,
  RotateCcw,
  Wand2,
  ChevronDown,
  Pencil,
} from "lucide-react";
import { copyText } from "@/lib/clipboard";
import { toast } from "sonner";
import { z } from "zod";
import { askLecturer, getMyMemory, clearMyMemory } from "@/lib/chat.functions";
import { getMyChatBanStatus } from "@/lib/moderation.functions";
import { chatBanBannerText, type ChatBanStatus } from "@/lib/moderation";
import { messagesToPdf, slugForFile } from "@/lib/chat-pdf";
import { createThreadLoadGuard, shouldApplyThreadResult } from "@/lib/chat-thread-guard";
import {
  getProfessorFreeState,
  initialProfessorFreeState,
  consumeProfessorTokens,
  saveLastProfessorPrompt,
  getLastProfessorPrompt,
  professorTokenCost,
  formatCountdown,
  PROFESSOR_FREE_BUDGET,
  PROFESSOR_FREE_WINDOW_MS,
  type ProfessorFreeState,
} from "@/lib/professor-free";

const searchSchema = z.object({ t: z.string().uuid().optional() });

export const Route = createFileRoute("/chat")({
  validateSearch: searchSchema,
  head: () => ({
    meta: pageMeta({
      title: "Augur AI — Nigerian University Study Buddy",
      description:
        "Ask Augur AI about JAMB, coursework and study plans by text or voice, upload PDFs for flashcards and earn reading XP.",
      path: "/chat",
    }),
    links: canonical("/chat"),
    scripts: serviceJsonLd({
      name: "Augur AI Study Buddy",
      serviceType: "AI tutoring",
      description:
        "AI tutoring for Nigerian students covering JAMB drills, coursework explanations, past questions and study blueprints.",
      path: "/chat",
    }),
  }),

  component: ChatPage,
});

type Thread = { id: string; title: string; room: string; updated_at: string };
type Attachment = { url: string; name: string; mimeType: string; path?: string };
type Message = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  attachments: Attachment[];
  sources?: { title: string; snippet?: string; url: string }[] | null;
  created_at: string;
};

const ROOMS = [
  { id: "study-buddy", label: "Study Buddy", desc: "University coursework, assignments and CGPA", icon: Sparkles },
  { id: "professor", label: "Professor Augur", desc: "JAMB \u00b7 WAEC \u00b7 NECO exam coach", icon: GraduationCap },
];

// Legacy rooms saved before the two-persona update fall back to Study Buddy.
function personaForRoom(room: string | undefined | null): string {
  return room === "professor" ? "professor" : "study-buddy";
}

function ChatPage() {
  const { user, loading } = useAuth();
  const { t: activeIdParam } = Route.useSearch();
  const navigate = useNavigate();

  const list = useServerFn(listThreads);
  const create = useServerFn(createThread);
  const remove = useServerFn(deleteThread);
  const loadMsgs = useServerFn(listMessages);
  const send = useServerFn(sendChatMessage);
  const editMsg = useServerFn(editChatMessage);
  const genCards = useServerFn(generateFlashcardsFromAttachment);
  const summarise = useServerFn(summariseAttachment);
  const ask = useServerFn(askLecturer);
  const getBan = useServerFn(getMyChatBanStatus);

  const getUsageFn = useServerFn(getMyUsage);
  const getBadgesFn = useServerFn(getMyProfileBadges);

  const [threads, setThreads] = useState<Thread[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  // Staggered fade-in (reference 73): only a newly arrived Augur AI answer
  // fades in word by word, once. Older answers render plain, so history
  // never re-animates on poll refreshes.
  const seenAssistantIdsRef = useRef<Set<string>>(new Set());
  const [freshAssistantId, setFreshAssistantId] = useState<string | null>(null);
  useEffect(() => {
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (!last || seenAssistantIdsRef.current.has(last.id)) return;
    setFreshAssistantId(last.id);
    const t = window.setTimeout(() => {
      seenAssistantIdsRef.current.add(last.id);
      setFreshAssistantId((cur) => (cur === last.id ? null : cur));
    }, 1600);
    return () => window.clearTimeout(t);
  }, [messages]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [replyStyle, setReplyStyle] = useReplyStyle();
  const [uploading, setUploading] = useState(false);
  const [quiz, setQuiz] = useState<{ name: string; cards: { q: string; a: string }[]; sourceCards: { q: string; a: string }[]; opts: string[][]; i: number; score: number; picked: number | null; done: boolean; attempt: number } | null>(null);
  const [showCite, setShowCite] = useState(false);
  const [showGrad, setShowGrad] = useState<null | "thesis" | "code" | "seminar">(null);
  const [showRecorder, setShowRecorder] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<
    { path: string; name: string; mimeType: string } | null
  >(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [tier, setTier] = useState<string>("free");
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [chatBan, setChatBan] = useState<ChatBanStatus | null>(null);
  const [profFree, setProfFree] = useState<ProfessorFreeState>(() => initialProfessorFreeState());
  const [nowTick, setNowTick] = useState(0);
  const [showProfExhausted, setShowProfExhausted] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const isPremium = !!tier && tier !== "free";
  // Professor Augur requires the Lecturer tier specifically, not just any paid plan.
  const isLecturer = tier === "lecturer";
  const chatUsed = usage?.used ?? 0;
  const chatLimit = usage?.limit ?? FREE_CHAT_LIMIT;
  const chatLeft = Math.max(0, chatLimit - chatUsed);

  function refreshUsage() {
    getUsageFn({})
      .then((r: any) => setUsage({ used: r?.used?.chat ?? 0, limit: r?.limits?.chat ?? FREE_CHAT_LIMIT }))
      .catch(() => {});
  }

  // Source of truth for premium is profiles.subscription_tier (via badges).
  useEffect(() => {
    if (!user) return;
    getBadgesFn({})
      .then((r: any) => setTier(r?.subscription_tier ?? "free"))
      .catch(() => setTier("free"));
    refreshUsage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  useEffect(() => {
    setNowTick(Date.now());
    setProfFree(getProfessorFreeState(user?.id));
    const id = window.setInterval(() => {
      setNowTick(Date.now());
      setProfFree(getProfessorFreeState(user?.id));
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  useEffect(() => {
    if (!user) return;
    getBan({})
      .then((st: any) => setChatBan(st as ChatBanStatus))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  async function refreshChatBan() {
    try {
      setChatBan((await getBan({})) as ChatBanStatus);
    } catch {}
  }
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const failedRetryRef = useRef<{ content: string; attachments: { path: string; name: string; mimeType: string }[]; room: string } | null>(null);
  // Out-of-order load guard: a slow load for a chat you have already left
  // must never overwrite the chat now on screen.
  const loadGuardRef = useRef<ReturnType<typeof createThreadLoadGuard> | null>(null);
  if (!loadGuardRef.current) loadGuardRef.current = createThreadLoadGuard();
  const activeIdRef = useRef<string | undefined>(activeIdParam);
  useEffect(() => {
    activeIdRef.current = activeIdParam;
  }, [activeIdParam]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeIdParam) ?? null,
    [threads, activeIdParam],
  );

  const activePersona = personaForRoom(activeThread?.room);
  const isProfessor = activePersona === "professor";

  function exportPdf() {
    const usable = messages.filter((m) => m.role !== "system" && m.content.trim());
    if (usable.length === 0) {
      toast.error("Nothing to export yet, ask a question first.");
      return;
    }
    const title = activeThread?.title && activeThread.title !== "New chat"
      ? activeThread.title
      : isProfessor
        ? "Professor Augur session"
        : "Augur AI study notes";
    messagesToPdf({
      title,
      messages: usable.map((m) => ({ role: m.role, content: cleanAugurText(m.content) })),
      fileName: `Augur-${slugForFile(title)}.pdf`,
    });
    toast.success("PDF downloaded");
  }

  // Load threads on sign-in
  useEffect(() => {
    if (!user) return;
    list().then((rows) => {
      setThreads(rows);
      if (!activeIdParam && rows.length > 0) {
        navigate({ to: "/chat", search: { t: rows[0].id }, replace: true });
      }
    }).catch((e) => toast.error(e.message));
  }, [user]);

  // Load messages (guarded: only the newest load for the still-open
  // thread may land; a slow earlier reply is dropped, never shown here)
  useEffect(() => {
    setAiNotice(null);
    failedRetryRef.current = null;
    if (!activeIdParam) {
      loadGuardRef.current?.invalidate();
      setMessages([]);
      return;
    }
    const token = loadGuardRef.current!.begin(activeIdParam);
    setMessages([]);
    loadMsgs({ data: { threadId: activeIdParam } })
      .then((rows) => {
        if (loadGuardRef.current?.isCurrent(token)) setMessages(rows);
      })
      .catch((e) => {
        if (loadGuardRef.current?.isCurrent(token)) toast.error(e.message);
      });
  }, [activeIdParam]);

  // Autoscroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  async function newThread(room = "study-buddy") {
    if (room === "professor" && !isLecturer) {
      const st = getProfessorFreeState(user?.id);
      setProfFree(st);
      if (st.exhausted) {
        setShowProfExhausted(true);
        return;
      }
      // Free time use: 25 tokens / 4h window — opening the tab is free.
    }
    try {
      const t = await create({ data: { room: personaForRoom(room), title: "New chat" } });
      setThreads((cur) => [{ ...t, updated_at: new Date().toISOString() }, ...cur]);
      navigate({ to: "/chat", search: { t: t.id } });
      setSidebarOpen(false);
    } catch (e: any) {
      toast.error(e.message ?? "Couldn't start a chat");
    }
  }

  function openProfessor() {
    if (!isLecturer) {
      const st = getProfessorFreeState(user?.id);
      setProfFree(st);
      if (st.exhausted) {
        setShowProfExhausted(true);
        return;
      }
    }
    void newThread("professor");
  }

  // Exhausted free Professor -> carry the last Professor prompt into Study Buddy.
  async function handOffToStudyBuddy() {
    const last = getLastProfessorPrompt(user?.id) || input.trim();
    setShowProfExhausted(false);
    setBanner(null);
    try {
      const t = await create({ data: { room: "study-buddy", title: "New chat" } });
      setThreads((cur) => [{ ...t, updated_at: new Date().toISOString() }, ...cur]);
      navigate({ to: "/chat", search: { t: t.id } });
      setSidebarOpen(false);
      if (last) {
        setInput(last);
        toast.success("Carried your question over to Study Buddy — tap send");
      } else {
        toast.success("Switched to Study Buddy");
      }
    } catch (e: any) {
      // Never a dead end: at least keep the prompt in the composer.
      if (last) setInput(last);
      toast.error(e.message ?? "Couldn't open Study Buddy");
    }
  }

  // Web sources travel transiently in the send/ask return value (the live
  // table has no `sources` column). Attach them to the last assistant bubble
  // so the "From the web" links still render for this reply.
  function mergeSources(fresh: Message[], srcs: any): Message[] {
    if (!Array.isArray(srcs) || srcs.length === 0) return fresh;
    const idx = [...fresh].map((m) => m.role).lastIndexOf("assistant");
    if (idx < 0) return fresh;
    const next = [...fresh];
    next[idx] = { ...next[idx], sources: srcs };
    return next;
  }

  // Edit one of my own sent messages (Copy + Edit for sent messages,
  // 25 Dec 2026). The server function re-checks the new words and only
  // ever updates a row owned by this student with role "user".
  async function editOwnMessage(messageId: string, content: string) {
    const updated = await editMsg({ data: { messageId, content } });
    setMessages((cur) =>
      cur.map((m) => (m.id === updated.id ? { ...m, ...updated, sources: m.sources } : m)),
    );
    toast.success("Message edited");
  }

  function regenerateLast() {
    if (sending) return;
    const lastUser = [...messages].reverse().find((mm) => mm.role === "user");
    if (!lastUser) { toast.error("Nothing to regenerate yet"); return; }
    void submit(lastUser.content);
  }

  async function deleteT(id: string) {
    await remove({ data: { threadId: id } });
    setThreads((cur) => cur.filter((t) => t.id !== id));
    if (activeIdParam === id) navigate({ to: "/chat", search: {} });
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    const uploadCapMb = isPremium ? 20 : 5;
    if (file.size > uploadCapMb * 1024 * 1024) {
      toast.error(`File too large (max ${uploadCapMb}MB${isPremium ? "" : " on Free — upgrade for 20MB"})`);
      return;
    }
    // Sanitise the ending: only plain letters/digits from a known-safe list
    // may reach the storage path, so a crafted file name cannot smuggle a
    // slash, a second ending, or a dangerous type into storage. When the
    // name ending is unusable, fall back to the file's own declared type.
    const rawExt = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10);
    const EXT_BY_MIME: Record<string, string> = {
      "application/pdf": "pdf",
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/avif": "avif",
      "image/bmp": "bmp",
      "image/heic": "heic",
      "image/heif": "heif",
      "image/tiff": "tiff",
    };
    const SAFE_EXTS = new Set([...Object.values(EXT_BY_MIME), "jpeg", "tif"]);
    const ext = SAFE_EXTS.has(rawExt) ? rawExt : (EXT_BY_MIME[file.type] ?? "");
    if (!ext) {
      toast.error("Unsupported file type. Please attach a PDF or a photo.");
      return;
    }
    if (looksOffline()) {
      toast.error(OFFLINE_UPLOAD_MESSAGE);
      return;
    }
    setUploading(true);
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("chat-uploads").upload(path, file);
    setUploading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPendingAttachment({ path, name: file.name, mimeType: file.type || "application/octet-stream" });
    toast.success(`${file.name} attached`);
  }

  async function submit(
    override?: string,
    forceRoom?: string,
    opts?: { attachments?: { path: string; name: string; mimeType: string }[]; isRetry?: boolean },
  ) {
    const text = override ?? input;
    const sendAsProfessor = forceRoom ? forceRoom === "professor" : isProfessor;
    const activeAttachment = opts?.attachments ? (opts.attachments[0] ?? null) : pendingAttachment;
    const isRetry = !!opts?.isRetry;
    if (!text.trim() && !activeAttachment) return;
    if (sending) return;
    if (chatBan?.banned) {
      toast.error(chatBanBannerText(chatBan) ?? "You are banned from chat");
      return;
    }
    setBanner(null);
    if (!isRetry) {
      setAiNotice(null);
      failedRetryRef.current = null;
    }
    let threadId = activeIdParam;
    if (!threadId) {
      // No active thread: start the persona the user is in.
      if (sendAsProfessor && !isLecturer && !isRetry) {
        const st = getProfessorFreeState(user?.id);
        setProfFree(st);
        const cost = professorTokenCost(!!(activeAttachment && activeAttachment.mimeType.startsWith("image/")));
        if (st.remaining < cost) {
          saveLastProfessorPrompt(text, user?.id);
          setShowProfExhausted(true);
          return;
        }
      }
      const persona = sendAsProfessor ? "professor" : "study-buddy";
      try {
        const t = await create({ data: { room: persona, title: "New chat" } });
        setThreads((cur) => [{ ...t, updated_at: new Date().toISOString() }, ...cur]);
        threadId = t.id;
        navigate({ to: "/chat", search: { t: threadId } });
      } catch (e: any) {
        toast.error(e.message ?? "Couldn't start a chat");
        return;
      }
    }

    // Free Professor budget: text = 1 token, image attachment = 3 tokens.
    // Skipped on a safe retry — the first attempt already spent the tokens.
    if (sendAsProfessor && !isLecturer && !isRetry) {
      const cost = professorTokenCost(!!(activeAttachment && activeAttachment.mimeType.startsWith("image/")));
      const next = consumeProfessorTokens(cost, user?.id);
      if (!next) {
        setProfFree(getProfessorFreeState(user?.id));
        saveLastProfessorPrompt(text, user?.id);
        setShowProfExhausted(true);
        return;
      }
      setProfFree(next);
      saveLastProfessorPrompt(text || input, user?.id);
    }
    setSending(true);
    const baselineIds = new Set(messages.map((m) => m.id));
    // Optimistic user message. Skipped on a safe retry: the saved turn is
    // already in the thread, so a second bubble would duplicate it.
    const attachments = activeAttachment
      ? [{ url: "", name: activeAttachment.name, mimeType: activeAttachment.mimeType }]
      : [];
    const optimistic: Message = {
      id: `tmp-${Date.now()}`,
      role: "user",
      content: text || "(attached file)",
      attachments,
      created_at: new Date().toISOString(),
    };
    if (!isRetry) setMessages((cur) => [...cur, optimistic]);
    const contentToSend = text || `I've attached ${activeAttachment?.name}. Please summarise it and help me understand it.`;
    const attToSend = activeAttachment ? [activeAttachment] : [];
    if (!isRetry) {
      setInput("");
      setPendingAttachment(null);
    }

    try {
      if (sendAsProfessor) {
        // Professor Augur: deep/pro model server-side; reads text only.
        if (attToSend.length > 0) {
          toast.error("Professor Augur reads text \u2014 attach files in Study Buddy");
        }
        const res = await ask({ data: { threadId, question: contentToSend, model: "deep" } });
        // Reload messages fresh (gets real IDs + signed URLs)
        const fresh = await loadMsgs({ data: { threadId } });
        if (shouldApplyThreadResult(threadId, activeIdRef.current)) {
          setMessages(mergeSources(fresh as Message[], (res as any)?.sources));
        }
      } else {
        // Study Buddy: fast model server-side; mode/model are locked literals.
        const res = await send({
          data: { threadId, content: contentToSend, attachments: attToSend, mode: "study-buddy", style: replyStyle, model: "fast" },
        });
        const fresh = await loadMsgs({ data: { threadId } });
        if (shouldApplyThreadResult(threadId, activeIdRef.current)) {
          setMessages(mergeSources(fresh as Message[], (res as any)?.sources));
        }
      }
      setAiNotice(null);
      failedRetryRef.current = null;
      refreshUsage();
    } catch (e: any) {
      const msg = friendlyAiErrorMessage(e?.message ?? "Failed to send");
      if (/Premium feature|limit reached|blocked|banned|18\+/i.test(msg)) {
        // Product notices use the existing inline banner only — one clear
        // notice, never a header-covering toast on top of it.
        setBanner(msg);
        if (/blocked|banned|18\+/i.test(msg)) void refreshChatBan();
        setMessages((cur) => cur.filter((m) => m.id !== optimistic.id));
      } else if (isRetryableAiError(msg)) {
        // Provider busy / no answer: keep the student's question, show one
        // inline notice above the composer (never over the header/avatar/
        // menu), and remember the exact prompt so Try again resends it
        // safely without duplicating the saved user turn.
        failedRetryRef.current = {
          content: contentToSend,
          attachments: attToSend,
          room: sendAsProfessor ? "professor" : "study-buddy",
        };
        setAiNotice(msg);
        try {
          const fresh = (await loadMsgs({ data: { threadId } })) as Message[];
          const gotAnswer = fresh.some((m) => m.role === "assistant" && !baselineIds.has(m.id));
          const savedPrompt = fresh.some(
            (m) =>
              m.role === "user" &&
              m.content.replace(/^\[Professor\]\s*/, "").trim() === contentToSend.trim(),
          );
          if (gotAnswer) {
            // The answer actually landed despite the error surface.
            if (shouldApplyThreadResult(threadId, activeIdRef.current)) setMessages(fresh);
            setAiNotice(null);
            failedRetryRef.current = null;
            refreshUsage();
          } else if (savedPrompt) {
            // Prompt is saved server-side; show the real copy, no tmp bubble.
            if (shouldApplyThreadResult(threadId, activeIdRef.current)) setMessages(fresh);
          } else if (!isRetry) {
            // Nothing saved yet (failed before insert): keep the optimistic
            // bubble so the question is not lost.
            if (shouldApplyThreadResult(threadId, activeIdRef.current)) {
              setMessages((cur) =>
                cur.some((m) => m.id === optimistic.id) ? cur : [...cur, optimistic],
              );
            }
          }
        } catch {
          if (!isRetry && shouldApplyThreadResult(threadId, activeIdRef.current)) {
            setMessages((cur) =>
              cur.some((m) => m.id === optimistic.id) ? cur : [...cur, optimistic],
            );
          }
        }
      } else {
        toast.error(msg);
        setMessages((cur) => cur.filter((m) => m.id !== optimistic.id));
      }
    } finally {
      setSending(false);
    }
  }

  // Manual retry for a provider-busy failure: resends the exact failed
  // prompt with its attachment. The server reuses the already-saved user
  // turn, so this never duplicates the question (and, for Study Buddy,
  // never spends chat quota or Professor tokens a second time).
  async function retryFailedSend() {
    const failed = failedRetryRef.current;
    if (!failed || sending) return;
    setAiNotice(null);
    await submit(failed.content, failed.room, { attachments: failed.attachments, isRetry: true });
  }

  async function generateFlashcards(asQuiz: boolean = false) {
    const threadAtStart = activeIdParam;
    if (!pendingAttachment) {
      toast.error("Attach a PDF or image first");
      return;
    }
    setSending(true);
    try {
      const res = await genCards({
        data: {
          attachmentPath: pendingAttachment.path,
          mimeType: pendingAttachment.mimeType,
          name: pendingAttachment.name,
        },
      });
      toast.success(`Generated ${res.cards.length} flashcards from "${res.deckName}"`);
      setAiNotice(null);
      if (asQuiz) startQuiz(res.cards, res.deckName);
      // Post a system-like assistant message showing cards
      const summary = res.cards
        .map((c, i) => `**Q${i + 1}.** ${c.q}\n**A.** ${c.a}`)
        .join("\n\n");
      if (!threadAtStart || shouldApplyThreadResult(threadAtStart, activeIdRef.current)) {
        setMessages((cur) => [
          ...cur,
          {
            id: `flash-${Date.now()}`,
            role: "assistant",
            content: `📇 **Flashcards from ${res.deckName}**\n\n${summary}${res.pdfId ? `\n\n[Open reader & earn XP →](/read/${res.pdfId})` : ""}`,
            attachments: [],
            created_at: new Date().toISOString(),
          },
        ]);
      }
      setPendingAttachment(null);
    } catch (e: any) {
      const msg = friendlyAiErrorMessage(e?.message ?? "Couldn't generate flashcards");
      if (isRetryableAiError(msg)) {
        // Attachment chip stays put, so another tap retries safely; the
        // notice sits above the composer instead of over the header.
        setBanner(null);
        failedRetryRef.current = null;
        setAiNotice(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setSending(false);
    }
  }

  function startQuiz(cards: { q: string; a: string }[], name: string, opts?: { retry?: boolean; attempt?: number }) {
    // On retry after a fail, auto-generate a NEW random set: a different
    // random subset (10 cards max from a bigger deck), reshuffled order, and
    // never the same sequence as the attempt just finished.
    const isRetry = !!opts?.retry;
    const attempt = opts?.attempt ?? 1;
    let runCards = cards;
    if (isRetry && cards.length > 0) {
      const key = `study-quiz-${name}`;
      const asQuestions = cards.map((c) => ({ q: c.q, options: [c.a, ...cards.filter((o) => o.a !== c.a && o.q !== c.q).map((o) => o.a).slice(0, 3)], answer: 0 }));
      const remixed = remixAndRemember(key, asQuestions, Math.min(10, cards.length));
      const byQ = new Map(cards.map((c) => [c.q, c]));
      runCards = remixed.map((r) => byQ.get(r.q) ?? { q: r.q, a: r.options[r.answer] ?? "" });
    } else if (cards.length > 0) {
      setLastSignature(`study-quiz-${name}`, signatureOf(cards.map((c) => ({ q: c.q, options: [c.a], answer: 0 }))));
    }
    const opts2 = runCards.map((c) => {
      const pool = cards.filter((o) => o.a !== c.a).map((o) => String(o.a).slice(0, 220));
      const sh = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
      return [...sh, String(c.a).slice(0, 220)].sort(() => Math.random() - 0.5);
    });
    setQuiz({ name, cards: runCards, sourceCards: cards, opts: opts2, i: 0, score: 0, picked: null, done: false, attempt });
  }

  async function generateSummary() {
    const threadAtStart = activeIdParam;
    if (!pendingAttachment) {
      toast.error("Attach a PDF or image first");
      return;
    }
    setSending(true);
    try {
      const res = await summarise({
        data: { attachmentPath: pendingAttachment.path, mimeType: pendingAttachment.mimeType, name: pendingAttachment.name },
      });
      if (!threadAtStart || shouldApplyThreadResult(threadAtStart, activeIdRef.current)) {
        setMessages((cur) => [
          ...cur,
          {
            id: `summary-${Date.now()}`,
            role: "assistant",
            content: `📝 **Structured summary — ${res.deckName}**\n\n${res.summary}`,
            attachments: [],
            created_at: new Date().toISOString(),
          },
        ]);
      }
      toast.success("Summary ready");
      setAiNotice(null);
    } catch (e: any) {
      const msg = friendlyAiErrorMessage(e?.message ?? "Couldn't summarise");
      if (isRetryableAiError(msg)) {
        setBanner(null);
        failedRetryRef.current = null;
        setAiNotice(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setSending(false);
    }
  }

  if (!user && !loading) {
    return (
      <div className="page-enter min-h-screen overflow-x-hidden bg-background">
        <SiteHeader />
        <main className="relative mx-auto max-w-3xl px-4 py-16 text-center">
          <div className="mx-auto max-w-md rounded-3xl border border-border bg-card p-8 shadow-sm sm:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">AI study buddy</p>
            <h1 className="mt-3 font-display text-3xl font-semibold">Sign in to chat with Augur AI</h1>
            <p className="mt-4 text-muted-foreground">Free, private, and made for Nigerian students.</p>
            <Link
              to="/auth"
              className="mt-6 inline-flex rounded-full bg-primary px-4 sm:px-6 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Sign in
            </Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="page-enter min-h-screen overflow-x-hidden bg-background">
      <SiteHeader />
      <main className="relative mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
        {/* Clean header: title + usage + actions, persona tabs on their own row */}
        <div className="relative z-20 mb-3 border-b border-border/70 pb-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground lg:hidden"
              aria-label="Open chats"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-lg font-semibold leading-tight sm:text-xl">
                {isProfessor ? "Professor Augur" : "Augur AI"}
              </h1>
              <p className="truncate text-xs text-muted-foreground">
                {isProfessor ? "JAMB \u00b7 WAEC \u00b7 NECO exam coach" : "Study Buddy \u00b7 coursework, assignments & CGPA"}
              </p>
            </div>
            {!isPremium ? (
              <Link
                to="/pricing"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
                aria-label={`${chatLeft} free messages left today`}
              >
                <Zap className="h-3.5 w-3.5 text-amber-500" />
                {chatLeft}/{chatLimit} left
              </Link>
            ) : (
              <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-primary/10 px-3 text-xs font-semibold text-primary">
                <Sparkles className="h-3.5 w-3.5" /> Unlimited
              </span>
            )}
            <button
              onClick={exportPdf}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted"
              aria-label="Export PDF"
            >
              <FileDown className="h-5 w-5" />
            </button>
            <button
              onClick={() => newThread()}
              className="btn-press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              aria-label="New chat"
            >
              <Plus className="h-4 w-4" /> <span className="hidden sm:inline">New chat</span>
            </button>
          </div>
          <div
            role="tablist"
            aria-label="Choose persona"
            className="mt-3 grid grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isProfessor}
              onClick={() => { if (isProfessor) void newThread("study-buddy"); }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors ${!isProfessor ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              <Sparkles className="h-4 w-4 shrink-0" /> Study Buddy
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isProfessor}
              onClick={() => { if (!isProfessor) openProfessor(); }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors ${isProfessor ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              <GraduationCap className="h-4 w-4 shrink-0" /> Professor
              {!isLecturer ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  Free · {profFree.remaining}
                </span>
              ) : null}
            </button>
          </div>
        </div>


        {!isLecturer && (
          <div className="mb-3 flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-center text-xs text-muted-foreground" aria-live="polite">
            <GraduationCap className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
            <span>
              Free Professor: <strong className="font-semibold text-foreground">{profFree.remaining} of {PROFESSOR_FREE_BUDGET} tokens left</strong>
              {" · refreshes in "}
              <strong className="font-semibold text-foreground">{formatCountdown(Math.max(0, profFree.windowStart + PROFESSOR_FREE_WINDOW_MS - nowTick))}</strong>
              {profFree.exhausted ? " · free time is up" : ""}
            </span>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          {/* Sidebar */}
          {sidebarOpen && (
            <button aria-label="Close chats" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-30 bg-black/50 lg:hidden" />
          )}
          <aside
            className={`fixed inset-y-0 left-0 z-40 w-[85vw] max-w-[320px] overflow-y-auto bg-background p-4 shadow-2xl transition-transform lg:static lg:z-auto lg:w-auto lg:max-w-none lg:overflow-visible lg:bg-transparent lg:p-0 lg:shadow-none ${
              sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
            } ${sidebarOpen ? "block" : "hidden lg:block"}`}
          >
            <div className="flex items-center justify-between lg:hidden">
              <div className="text-sm font-semibold">Your chats</div>
              <button onClick={() => setSidebarOpen(false)} aria-label="Close" className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 space-y-4 lg:mt-0 lg:rounded-2xl lg:border lg:border-border lg:bg-card lg:p-4">
              <div>
                <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Start a new chat
                </div>
                <div className="grid gap-1.5">
                  {ROOMS.map((r) => {
                    const locked = false; // Professor free time use — openProfessor checks the 4h budget
                    return (
                      <button
                        key={r.id}
                        onClick={() => (r.id === "professor" ? openProfessor() : newThread(r.id))}
                        className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-transparent px-3 py-2.5 text-left text-sm transition-colors hover:border-primary/30 hover:bg-primary/5"
                      >
                        <r.icon className="h-4 w-4 shrink-0 text-primary" />
                        <span className="font-medium">{r.label}</span>
                        {locked ? (
                          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            Free time
                          </span>
                        ) : (
                          <span className="ml-auto hidden text-[10px] text-muted-foreground sm:block">{r.desc}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent
                </div>
                <ul className="space-y-1">
                  {threads.length === 0 && (
                    <li className="px-2 text-xs text-muted-foreground">No chats yet.</li>
                  )}
                  {threads.map((t) => {
                    const active = t.id === activeIdParam;
                    return (
                      <li key={t.id} className="group flex items-center gap-1">
                        <button
                          onClick={() => {
                            navigate({ to: "/chat", search: { t: t.id } });
                            setSidebarOpen(false);
                          }}
                          className={`flex-1 truncate rounded-lg px-3 py-2.5 min-h-[44px] text-left text-sm ${
                            active
                              ? "bg-primary text-primary-foreground shadow-[0_8px_24px_-10px_var(--color-primary)]"
                              : "hover:bg-primary/10"
                          }`}
                        >
                          {t.title}
                        </button>
                        <button
                          onClick={() => deleteT(t.id)}
                          className="rounded p-1.5 text-muted-foreground opacity-0 group-hover:opacity-60 hover:!opacity-100 hover:text-destructive"
                          aria-label="Delete chat"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <MemoryPanel />
            </div>
          </aside>

          {/* Chat pane */}
          <section className="flex h-[calc(100dvh-13rem)] min-h-[420px] flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-sm sm:h-[calc(100dvh-14rem)] sm:min-h-[500px]">
            <div ref={scrollRef} className="chat-scroll min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 pb-6 sm:p-5 sm:pb-8">
              {messages.length === 0 && !sending && (
                <EmptyHint activeRoom={activeThread?.room ?? "study-buddy"} onSend={(q) => void submit(q)} onOpenPanel={(k) => setShowGrad(k)} />
              )}
              {messages.map((m) => (
                <Bubble key={m.id} m={m} onRegenerate={() => regenerateLast()} onEdit={editOwnMessage} animate={m.id === freshAssistantId} />
              ))}
              {sending && (
                <div className="flex items-center gap-2" aria-live="polite">
                  <span className="inline-flex items-center justify-center rounded-full border border-border bg-muted px-2.5 py-1.5">
                    <Suspense
                      fallback={
                        <span className="inline-flex items-center gap-1.5" aria-hidden="true">
                          <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
                          <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
                          <span className="h-2 w-2 animate-bounce rounded-full bg-primary" />
                        </span>
                      }
                    >
                      <ThinkingOrbLazy state="composing" size={20} aria-label="Augur is thinking" />
                    </Suspense>
                  </span>
                  <span className="text-xs text-muted-foreground">Augur is thinking…</span>
                </div>
              )}
            </div>

            {/* Composer */}
            <div className="border-t border-border/50 bg-background/40 p-3 backdrop-blur-md pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {pendingAttachment && (
                <div className="mb-2 flex w-full min-w-0 max-w-full items-center justify-between gap-2 rounded-xl border border-border/50 bg-card/60 px-3 py-2 text-xs backdrop-blur-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    {pendingAttachment.mimeType.startsWith("image/") ? (
                      <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{pendingAttachment.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => generateFlashcards(false)}
                      className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-foreground hover:bg-accent/80"
                    >
                      ✨ Flashcards
                    </button>
                    <button
                      onClick={() => generateFlashcards(true)}
                      className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:bg-primary/80"
                    >
                      🎯 Quiz me
                    </button>
                    <button
                      onClick={generateSummary}
                      className="rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      📝 Summarise
                    </button>
                    <button
                      onClick={() => setPendingAttachment(null)}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted-foreground hover:text-destructive"
                      aria-label="Remove"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
              {quiz && (
                <div className="mb-2 rounded-2xl border border-primary/30 bg-card/70 p-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-primary">Quiz mode · {quiz.name}</span>
                    <span>Q {quiz.i + 1}/{quiz.cards.length} · Score {quiz.score} · Attempt {quiz.attempt}{quiz.attempt > 1 ? " · new random questions" : ""}</span>
                  </div>
                  {!quiz.done ? (
                    <>
                      <p className="mt-2 text-sm font-medium">{quiz.cards[quiz.i]?.q}</p>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {quiz.opts[quiz.i]?.map((o, oi) => {
                          const isCorrect = o === quiz.cards[quiz.i].a;
                          const picked = quiz.picked !== null;
                          return (
                            <button
                              key={oi}
                              disabled={picked}
                              onClick={() => setQuiz((q) => (q && q.picked === null ? { ...q, picked: oi, score: q.score + (o === q.cards[q.i].a ? 1 : 0) } : q))}
                              className={`rounded-xl border px-3 py-2 text-left text-sm ${picked && isCorrect ? "border-emerald-500/60 bg-emerald-500/10" : picked && oi === quiz.picked ? "border-destructive/60 bg-destructive/10" : "border-border/60 hover:border-primary/40"}`}
                            >
                              <span className="mr-2 font-semibold text-primary">{String.fromCharCode(65 + oi)}.</span>{o}
                            </button>
                          );
                        })}
                      </div>
                      {quiz.picked !== null && (
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground">Answer: {quiz.cards[quiz.i].a}</span>
                          {quiz.i + 1 < quiz.cards.length ? (
                            <button onClick={() => setQuiz((q) => (q ? { ...q, i: q.i + 1, picked: null } : q))} className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground">Next</button>
                          ) : (
                            <button onClick={() => setQuiz((q) => (q ? { ...q, done: true } : q))} className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground">Finish</button>
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="mt-2 text-center">
                      <p className="text-lg font-semibold">You scored {quiz.score} of {quiz.cards.length}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{quiz.score / Math.max(1, quiz.cards.length) >= 0.7 ? "Admission level — keep the pace." : "Good start. Review the flashcards and retry with a fresh set of questions."}</p>
                      <div className="mt-3 flex flex-wrap justify-center gap-2">
                        <button onClick={() => startQuiz(quiz.sourceCards, quiz.name, { retry: true, attempt: quiz.attempt + 1 })} className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground">{quiz.score / Math.max(1, quiz.cards.length) >= 0.7 ? "Try again — new random set" : "Retry with new questions"}</button>
                        <button onClick={() => setQuiz(null)} className="rounded-full border border-border px-4 py-1.5 text-xs">Close quiz</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {messages.length > 0 && (
                <div className="mb-2 flex gap-2 overflow-x-auto pb-1" aria-label="Quick actions">
                  {[
                    { label: "Explain simpler", prompt: "Explain that more simply, step by step." },
                    { label: "Give an example", prompt: "Give me a worked Nigerian exam-style example of that." },
                    { label: "Make a quiz", prompt: "Turn that into 5 practice questions with answers hidden until I try." },
                    { label: "Summarize", prompt: "Summarize your last answer in 5 bullet points." },
                  ].map((a) => (
                    <button
                      key={a.label}
                      type="button"
                      onClick={() => void submit(a.prompt)}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-primary" /> {a.label}
                    </button>
                  ))}
                </div>
              )}
              {!isProfessor && (
                <div className="mb-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTools((v) => !v)}
                    aria-expanded={showTools}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-primary" /> Tools
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showTools ? "rotate-180" : ""}`} />
                  </button>
                  <ReplyStylePicker value={replyStyle} onChange={setReplyStyle} />
                  {isProfessor ? null : null}
                </div>
              )}
              {showTools && !isProfessor && (
                <div className="mb-2 grid grid-cols-2 gap-1.5 rounded-2xl border border-border bg-card p-2 sm:grid-cols-4">
                  <button onClick={() => setShowCite((v) => !v)} className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-2 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">Citation · APA</button>
                  <button onClick={() => setShowRecorder((v) => !v)} className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-2 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">Lecture recorder</button>
                  <button onClick={() => { setInput("Career bridge: use my profile department, school and level. Which jobs fit my degree, what skills am I missing, which internships should I target, and how should I structure my CV? Be specific and practical for Nigeria."); toast.success("Career bridge prompt ready — tap send"); }} className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-2 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">Career bridge</button>
                  <button onClick={() => { setInput("Find Nigerian and international scholarships that match my profile (school, department, level). List each programme name, sponsor, what it covers, and how to apply. Use live web sources where possible."); toast.success("Scholarship finder prompt ready — tap send"); }} className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-2 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">Scholarships</button>
                  <button onClick={() => setShowGrad((v) => (v === "thesis" ? null : "thesis"))} className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-2 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">Thesis sync</button>
                  <button onClick={() => setShowGrad((v) => (v === "code" ? null : "code"))} className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-2 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">Code checker</button>
                  <button onClick={() => setShowGrad((v) => (v === "seminar" ? null : "seminar"))} className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-2 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">Seminar slides</button>
                </div>
              )}
              {showCite && !isProfessor && (
                <div className="mb-2">
                  <CitationMaker />
                </div>
              )}
              {showRecorder && !isProfessor && (
                <div className="mb-2">
                  <LectureRecorder
                    onTranscript={(t) => {
                      setInput((cur) => (cur ? `${cur}\n\n${t}` : t));
                      setShowRecorder(false);
                      toast.success("Transcript in the composer — tap send for notes");
                    }}
                  />
                </div>
              )}
              {showGrad === "thesis" && !isProfessor && (
                <div className="mb-2"><ThesisSync isPremium={isPremium} /></div>
              )}
              {showGrad === "code" && !isProfessor && (
                <div className="mb-2"><CodeChecker /></div>
              )}
              {showGrad === "seminar" && !isProfessor && (
                <div className="mb-2"><SeminarGenerator /></div>
              )}
              {isProfessor && (
                <p className="mb-2 text-center text-[11px] text-muted-foreground">Professor Augur · JAMB · WAEC · NECO exam coach</p>
              )}
              {!isPremium && chatLeft === 0 && (
                <p className="mb-2 text-center text-[11px] text-muted-foreground">
                  Free messages used up —{" "}
                  <Link to="/pricing" className="font-medium text-primary underline underline-offset-2">
                    upgrade for unlimited
                  </Link>
                </p>
              )}
              {chatBan?.banned ? (
                <div role="alert" className="mb-2 flex items-center justify-center gap-2 rounded-xl border border-red-400/40 bg-red-400/10 px-3 py-2 text-center text-xs text-red-200">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>{chatBanBannerText(chatBan)}</span>
                </div>
              ) : null}
              {banner && (
                <div className="mb-2 flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-center text-xs text-amber-200">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>{banner}</span>
                  {/banned/i.test(banner) ? null : (
                    <Link to="/pricing" className="font-semibold underline underline-offset-2">
                      Upgrade
                    </Link>
                  )}
                </div>
              )}

              {aiNotice && (
                <div role="alert" className="mb-2 flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-center text-xs text-amber-200">
                  <span>{aiNotice}</span>
                  {failedRetryRef.current ? (
                    <button
                      type="button"
                      onClick={() => void retryFailedSend()}
                      disabled={sending}
                      className="inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-2 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Try again
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setAiNotice(null);
                      failedRetryRef.current = null;
                    }}
                    aria-label="Dismiss"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-amber-400/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
                className="bg-card border border-border text-card-foreground flex items-center gap-1 rounded-full px-2 py-1.5 shadow-sm"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,image/*"
                  className="hidden"
                  onChange={onFile}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground disabled:opacity-50"
                  aria-label="Attach"
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => cameraRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground disabled:opacity-50"
                  aria-label="Snap a photo of a problem to solve"
                  title="Snap to solve — photo of a problem or whiteboard"
                >
                  📸
                </button>
                <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
                <textarea aria-label="Message Augur"
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    const el = e.target;
                    el.style.height = "auto";
                    el.style.height = Math.min(el.scrollHeight, 120) + "px";
                  }}
                  placeholder="Ask Augur…"
                  disabled={!!chatBan?.banned}
                  rows={1}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                  className="max-h-[120px] min-w-0 flex-1 resize-none bg-transparent px-1 py-1.5 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
                <MicButton
                  disabled={sending}
                  onTranscript={(t) => setInput((cur) => (cur ? `${cur} ${t}` : t))}
                />
                <button
                  type="submit"
                  disabled={sending || !!chatBan?.banned || (!input.trim() && !pendingAttachment)}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                  aria-label="Send"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </section>
        </div>
      </main>
      {showProfExhausted && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Free Professor time is up">
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-6 text-center shadow-xl">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <GraduationCap className="h-6 w-6" />
            </div>
            <h2 className="font-display text-xl font-semibold">Free time is up</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Free Professor refreshes in{" "}
              <strong className="font-semibold text-foreground">{formatCountdown(Math.max(0, profFree.windowStart + PROFESSOR_FREE_WINDOW_MS - nowTick))}</strong>
              {" · "}0 tokens left this window. Your last Professor question is saved below.
            </p>
            {getLastProfessorPrompt(user?.id) ? (
              <p className="mt-3 line-clamp-3 rounded-2xl bg-muted px-3 py-2 text-left text-xs text-muted-foreground">
                "{getLastProfessorPrompt(user?.id)}"
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => void handOffToStudyBuddy()}
              className="btn-press mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Sparkles className="h-4 w-4" /> Continue in Study Buddy with that question
            </button>
            <button
              type="button"
              onClick={() => setShowProfExhausted(false)}
              className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-border px-4 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Stay here
            </button>
            <Link to="/pricing" className="mt-3 inline-block text-xs font-medium text-primary underline underline-offset-2">
              Upgrade for unlimited Professor Augur
            </Link>
          </div>
        </div>
      )}
      <SiteFooter />
    </div>
  );
}

function EmptyHint({ activeRoom, onSend, onOpenPanel }: { activeRoom: string; onSend?: (q: string) => void; onOpenPanel?: (k: "thesis" | "code" | "seminar") => void }) {
  const persona = personaForRoom(activeRoom);
  const room = ROOMS.find((r) => r.id === persona) ?? ROOMS[0];
  const suggestions =
    persona === "professor"
      ? ["JAMB Physics: motion past-question pattern, with a worked example", "WAEC Economics: how theory marks are allocated, step by step", "Run a NECO objective drill on Biology, one question at a time"]
      : ["Explain CGPA calculation with an example", "What's MTH 101 usually about?", "Plan a 2-week revision for my semester courses"];

  const isProfessorPersona = persona === "professor";
  return (
    <div className="mx-auto max-w-lg px-2 py-8 text-center sm:py-12">
      <div className={`mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl ${isProfessorPersona ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" : "bg-primary/10 text-primary"}`}>
        <room.icon className="h-7 w-7" />
      </div>
      <h2 className="font-display text-2xl font-semibold">Ask {room.label}</h2>
      <p className="mt-1.5 text-sm text-muted-foreground">{room.desc}. Tap a question to send it.</p>
      <div className="mt-6 grid gap-2 text-left sm:grid-cols-1">
        {suggestions.map((s) => (
          <button key={s} onClick={() => onSend?.(s)} className="min-h-[48px] rounded-2xl border border-border bg-card px-4 py-3 text-left text-sm text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5">
            {s}
          </button>
        ))}
      </div>
      {persona !== "professor" && onOpenPanel && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button onClick={() => onOpenPanel("thesis")} className="min-h-[44px] rounded-full bg-primary/10 px-4 py-2 text-xs font-semibold text-primary">📚 Thesis sync</button>
          <button onClick={() => onOpenPanel("code")} className="min-h-[44px] rounded-full bg-primary/10 px-4 py-2 text-xs font-semibold text-primary">⌨️ Code checker</button>
          <button onClick={() => onOpenPanel("seminar")} className="min-h-[44px] rounded-full bg-primary/10 px-4 py-2 text-xs font-semibold text-primary">📊 Seminar slides</button>
        </div>
      )}
    </div>
  );
}

// Renders assistant markdown-ish content with course-code chips.
// With animate=true (only the newest answer, reference 73) each word fades
// in after the previous one; counter carries the word order across lines.
// The words stay plain selectable text either way.
function nextStaggerDelay(counter: { n: number }): string {
  const d = staggeredDelayMs(counter.n);
  counter.n += 1;
  return `${d}ms`;
}

function renderContent(text: string, animate = false, counter: { n: number } = { n: 0 }) {
  // Split by course code pattern MTH 101 / MTH101 / CSC 202
  const re = /\b([A-Z]{2,4})\s?(\d{3})\b/g;
  const parts: Array<{ t: "text" | "chip"; v: string }> = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push({ t: "text", v: text.slice(last, m.index) });
    parts.push({ t: "chip", v: `${m[1]} ${m[2]}` });
    last = re.lastIndex;
  }
  if (last < text.length) parts.push({ t: "text", v: text.slice(last) });
  return parts.map((p, i) => {
    if (p.t === "chip") {
      const chip = (
        <span className="mx-0.5 inline-flex items-center rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
          {p.v}
        </span>
      );
      if (!animate) return <span key={i}>{chip}</span>;
      return (
        <span key={i} className="augur-stagger-word" style={{ animationDelay: nextStaggerDelay(counter) }}>
          {chip}
        </span>
      );
    }
    if (!animate) return <span key={i}>{p.v}</span>;
    return (
      <span key={i}>
        {p.v.split(/(\s+)/).map((tok, j) => {
          if (!tok || /^\s+$/.test(tok)) return <span key={j}>{tok}</span>;
          return (
            <span key={j} className="augur-stagger-word" style={{ animationDelay: nextStaggerDelay(counter) }}>
              {tok}
            </span>
          );
        })}
      </span>
    );
  });
}

// One shared Copy pill for both sides of the chat (Debola, 25 Dec 2026:
// "make that copy tag be the same as it is for augur ai not this big
// one", then "it's still there" with a phone screenshot). Colour alone
// (ef785fa) was not enough: the global coarse-pointer rule in
// styles.css forces every button to a visible min-height of 44px, so
// the pill rendered 44px tall and filled his short purple bubble.
// augur-chat-pill opts out of that visible minimum (styles.css) and
// hit-44 keeps the tap target big invisibly. Listen and Regenerate
// carry the same two classes so the whole action row is one small
// visible size. Only the emerald "Copied" state differs, and the copy
// behaviour/aria-label below are unchanged. Sent (user) messages get
// Copy + Edit in this same pill; Augur AI replies keep Listen / Copy /
// Regenerate, so the sender side never gains Listen or Regenerate.
const CHAT_COPY_PILL_CLASS =
  "augur-chat-pill hit-44 inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/50 px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground";

function Bubble({ m, onRegenerate, onEdit, animate = false }: { m: Message; onRegenerate?: () => void; onEdit?: (messageId: string, content: string) => Promise<void>; animate?: boolean }) {
  const mine = m.role === "user";
  const [copied, setCopied] = useState(false);
  // Own-message editing (25 Dec 2026): sent messages get Copy + Edit
  // only. The editor is local to this bubble; saving calls the parent,
  // which updates the saved message. Optimistic tmp bubbles (still
  // sending) have no saved row yet, so they cannot be edited.
  const editableText = m.content.replace(/^\[Professor\]\s*/, "");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(editableText);
  const [savingEdit, setSavingEdit] = useState(false);
  const canEdit = mine && !!onEdit && !m.id.startsWith("tmp-");
  const openEditor = () => {
    setDraft(editableText);
    setEditing(true);
  };
  const cancelEditor = () => {
    if (savingEdit) return;
    setDraft(editableText);
    setEditing(false);
  };
  const saveEditor = async () => {
    if (!canEdit || !onEdit || savingEdit) return;
    const next = draft.trim();
    if (!next) {
      toast.error("Write something first");
      return;
    }
    try {
      setSavingEdit(true);
      await onEdit(m.id, next);
      setEditing(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Couldn't edit that message");
    } finally {
      setSavingEdit(false);
    }
  };
  const clean = cleanAugurText(m.content);
  const staggerCounter = { n: 0 };
  const handleCopy = async () => {
    const ok = await copyText(clean);
    if (ok) {
      setCopied(true);
      toast.success("Copied");
      window.setTimeout(() => setCopied(false), 1600);
    } else {
      toast.error("Copy failed — long-press the text to copy");
    }
  };
  return (
    <div className={`group flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm sm:max-w-[85%] sm:px-4 ${
          mine
            ? "bg-primary text-primary-foreground shadow-[0_10px_30px_-12px_var(--color-primary)]"
            : "border border-border/50 bg-card/80 text-foreground shadow-[0_10px_30px_-14px_rgba(0,0,0,0.5)] backdrop-blur-sm"
        }`}
      >
        {m.attachments?.length > 0 && (
          <div className={`mb-2 flex flex-wrap gap-2 ${mine ? "justify-end" : ""}`}>
            {m.attachments.map((a, i) => (
              <div
                key={i}
                className="inline-flex items-center gap-1.5 rounded-md bg-background/50 px-2 py-1 text-xs text-foreground"
              >
                {a.mimeType?.startsWith("image/") ? <ImageIcon className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                <span className="max-w-[180px] truncate">{a.name}</span>
              </div>
            ))}
          </div>
        )}
        {editing ? (
          <div>
            <label className="sr-only" htmlFor={`edit-message-${m.id}`}>
              Edit your message
            </label>
            <textarea
              id={`edit-message-${m.id}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") cancelEditor();
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void saveEditor();
              }}
              rows={3}
              maxLength={4000}
              autoFocus
              disabled={savingEdit}
              aria-label="Edit your message"
              placeholder="Type your edited message"
              className="w-full resize-y rounded-xl border border-primary-foreground/30 bg-background/20 px-2.5 py-2 text-sm leading-relaxed text-inherit outline-none placeholder:text-primary-foreground/60 focus:border-primary-foreground/60 disabled:opacity-60"
            />
          </div>
        ) : (
          <div
            className="select-text whitespace-pre-wrap break-words leading-relaxed [overflow-wrap:anywhere]"
            style={{ WebkitTouchCallout: "default" } as React.CSSProperties}
          >
            {clean.split("\n").map((line, i) => (
              <div key={i}>{renderContent(line, animate, staggerCounter)}</div>
            ))}
          </div>
        )}
        {!mine && m.sources && m.sources.length > 0 && (
          <div className="mt-3 border-t border-border/40 pt-2">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Globe className="h-3 w-3" /> From the web
            </div>
            <ul className="space-y-1">
              {m.sources.slice(0, 5).map((s, i) => (
                <li key={i}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="line-clamp-1 block text-xs text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
                  >
                    {s.title || s.url}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {editing ? (
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void saveEditor()}
              disabled={savingEdit || draft.trim().length === 0 || draft.trim() === editableText.trim()}
              aria-label="Save edited message"
              className={`${CHAT_COPY_PILL_CLASS} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              <span>{savingEdit ? "Saving" : "Save"}</span>
            </button>
            <button
              type="button"
              onClick={cancelEditor}
              disabled={savingEdit}
              aria-label="Cancel editing"
              className={`${CHAT_COPY_PILL_CLASS} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </button>
          </div>
        ) : (
        <div className="mt-2 flex items-center gap-2">
          {!mine && m.content.trim().length > 0 && <SpeakButton text={clean} />}
          {m.content.trim().length > 0 && (
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? "Copied" : "Copy message"}
              className={`transition-all ${
                copied
                  ? "augur-chat-pill hit-44 inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-500"
                  : CHAT_COPY_PILL_CLASS
              } opacity-100 sm:opacity-70 sm:group-hover:opacity-100 sm:focus-visible:opacity-100`}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={openEditor}
              aria-label="Edit your message"
              className={`${CHAT_COPY_PILL_CLASS} opacity-100 sm:opacity-70 sm:group-hover:opacity-100 sm:focus-visible:opacity-100`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
          )}
          {!mine && onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              aria-label="Regenerate reply"
              className="augur-chat-pill hit-44 inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-muted px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Regenerate</span>
            </button>
          )}
        </div>
        )}
      </div>
    </div>
  );
}

/** Shows the student what Augur remembers about them across every chat. */
function MemoryPanel() {
  const load = useServerFn(getMyMemory);
  const wipe = useServerFn(clearMyMemory);
  const { user } = useAuth();
  const [summary, setSummary] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    load({})
      .then((r: any) => setSummary(r?.summary ?? ""))
      .catch(() => {});
  }, [user?.id]);

  if (!user || !summary.trim()) return null;

  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
      >
        <BrainCircuit className="h-3.5 w-3.5 text-primary" />
        What Augur remembers
      </button>
      {open && (
        <>
          <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{summary}</p>
          <button
            onClick={async () => {
              await wipe({});
              setSummary("");
              toast.success("Augur has forgotten your saved details.");
            }}
            className="mt-3 rounded-full border border-border px-3 py-1 text-[11px] font-medium hover:bg-destructive/10 hover:text-destructive"
          >
            Forget everything
          </button>
        </>
      )}
    </div>
  );
}
