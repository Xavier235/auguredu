import { useReplyStyle, ReplyStylePicker } from "@/hooks/use-reply-style";
import { pageMeta, canonical, serviceJsonLd } from "@/lib/seo";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import {
  listThreads,
  createThread,
  deleteThread,
  listMessages,
  sendChatMessage,
  generateFlashcardsFromAttachment,
  CHAT_MODES,
  AI_MODELS,
  type ChatMode,
  type AIModelKey,
} from "@/lib/chat.functions";
import { cleanAugurText } from "@/lib/text-clean";
import { MicButton, SpeakButton } from "@/components/voice";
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
  BookOpen,
  Menu,
  BrainCircuit,
  X,
  Globe,
  Zap,
  Brain,
  ChevronDown,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { askLecturer, getMyMemory, clearMyMemory } from "@/lib/chat.functions";
import { messagesToPdf, slugForFile } from "@/lib/chat-pdf";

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
type Attachment = { url: string; name: string; mimeType: string };
type Message = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  attachments: Attachment[];
  sources?: { title: string; snippet?: string; url: string }[] | null;
  created_at: string;
};

const ROOMS = [
  { id: "study-buddy", label: "Study Buddy", desc: "General AI help", icon: Sparkles },
  { id: "professor", label: "Professor Augur", desc: "Deep syllabus answers", icon: GraduationCap },
  { id: "jamb-tutor", label: "JAMB Tutor", desc: "UTME prep drills", icon: BookOpen },
  { id: "essay-coach", label: "Essay Coach", desc: "Writing feedback", icon: FileText },
];

function ChatPage() {
  const { user, loading } = useAuth();
  const { t: activeIdParam } = Route.useSearch();
  const navigate = useNavigate();

  const list = useServerFn(listThreads);
  const create = useServerFn(createThread);
  const remove = useServerFn(deleteThread);
  const loadMsgs = useServerFn(listMessages);
  const send = useServerFn(sendChatMessage);
  const genCards = useServerFn(generateFlashcardsFromAttachment);
  const ask = useServerFn(askLecturer);

  const [threads, setThreads] = useState<Thread[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<ChatMode>("study-buddy");
  const [replyStyle, setReplyStyle] = useReplyStyle();
  const [uploading, setUploading] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<
    { path: string; name: string; mimeType: string } | null
  >(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [aiModel, setAiModel] = useState<AIModelKey>(() => {
    try {
      const saved = localStorage.getItem("augur-ai-model");
      return saved === "deep" ? "deep" : "fast";
    } catch {
      return "fast";
    }
  });
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  function pickModel(m: AIModelKey) {
    setAiModel(m);
    setModelMenuOpen(false);
    try { localStorage.setItem("augur-ai-model", m); } catch {}
  }
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeIdParam) ?? null,
    [threads, activeIdParam],
  );

  const isProfessor = activeThread?.room === "professor";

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
      fileName: `augur-${slugForFile(title)}.pdf`,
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

  // Load messages
  useEffect(() => {
    if (!activeIdParam) {
      setMessages([]);
      return;
    }
    loadMsgs({ data: { threadId: activeIdParam } })
      .then(setMessages)
      .catch((e) => toast.error(e.message));
  }, [activeIdParam]);

  // Autoscroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  async function newThread(room = "study-buddy") {
    const t = await create({ data: { room, title: "New chat" } });
    setThreads((cur) => [{ ...t, updated_at: new Date().toISOString() }, ...cur]);
    navigate({ to: "/chat", search: { t: t.id } });
    setSidebarOpen(false);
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
    if (file.size > 20 * 1024 * 1024) {
      toast.error("File too large (max 20MB)");
      return;
    }
    setUploading(true);
    const ext = file.name.split(".").pop() || "bin";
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

  async function submit() {
    if (!input.trim() && !pendingAttachment) return;
    if (sending) return;
    let threadId = activeIdParam;
    if (!threadId) {
      const t = await create({ data: { room: "study-buddy", title: "New chat" } });
      setThreads((cur) => [{ ...t, updated_at: new Date().toISOString() }, ...cur]);
      threadId = t.id;
      navigate({ to: "/chat", search: { t: threadId } });
    }

    setSending(true);
    // Optimistic user message
    const attachments = pendingAttachment
      ? [{ url: "", name: pendingAttachment.name, mimeType: pendingAttachment.mimeType }]
      : [];
    const optimistic: Message = {
      id: `tmp-${Date.now()}`,
      role: "user",
      content: input || "(attached file)",
      attachments,
      created_at: new Date().toISOString(),
    };
    setMessages((cur) => [...cur, optimistic]);
    const contentToSend = input || `I've attached ${pendingAttachment?.name}. Please summarise it and help me understand it.`;
    const attToSend = pendingAttachment ? [pendingAttachment] : [];
    setInput("");
    setPendingAttachment(null);

    try {
      if (isProfessor) {
        await ask({ data: { threadId, question: contentToSend, model: aiModel } });
      } else {
        await send({
          data: { threadId, content: contentToSend, attachments: attToSend, mode, style: replyStyle, model: aiModel },
        });
      }
      // Reload messages fresh (gets real IDs + signed URLs)
      const fresh = await loadMsgs({ data: { threadId } });
      setMessages(fresh);
    } catch (e: any) {
      toast.error(e.message ?? "Failed to send");
      setMessages((cur) => cur.filter((m) => m.id !== optimistic.id));
    } finally {
      setSending(false);
    }
  }

  async function generateFlashcards() {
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
      // Post a system-like assistant message showing cards
      const summary = res.cards
        .map((c, i) => `**Q${i + 1}.** ${c.q}\n**A.** ${c.a}`)
        .join("\n\n");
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
      setPendingAttachment(null);
    } catch (e: any) {
      toast.error(e.message ?? "Couldn't generate flashcards");
    } finally {
      setSending(false);
    }
  }

  if (!user && !loading) {
    return (
      <div className="bg-grid-fine min-h-screen">
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="font-display text-3xl font-semibold">Sign in to chat with Augur AI</h1>
          <p className="mt-2 text-muted-foreground">Free, private, and made for Nigerian students.</p>
          <Link
            to="/auth"
            className="mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Sign in
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="bg-grid-fine min-h-screen overflow-x-hidden">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-border/60 p-2 lg:hidden"
              aria-label="Open chats"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="font-display text-xl font-semibold sm:text-2xl">
              {isProfessor ? (
                <>
                  <GraduationCap className="mr-2 inline h-5 w-5 text-amber-300" />
                  Professor Augur
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 inline h-5 w-5 text-primary" />
                  Augur AI
                </>
              )}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setModelMenuOpen((o) => !o)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent/10"
                aria-haspopup="menu"
                aria-expanded={modelMenuOpen}
                aria-label="Choose AI model"
              >
                {aiModel === "deep" ? <Brain className="h-3.5 w-3.5 text-primary" /> : <Zap className="h-3.5 w-3.5 text-amber-400" />}
                <span className="hidden sm:inline">{AI_MODELS[aiModel].label}</span>
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              </button>
              {modelMenuOpen && (
                <>
                  <button aria-label="Close model picker" className="fixed inset-0 z-30 cursor-default" onClick={() => setModelMenuOpen(false)} />
                  <div role="menu" className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-border bg-popover shadow-xl">
                    {(Object.keys(AI_MODELS) as AIModelKey[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        role="menuitemradio"
                        aria-checked={aiModel === k}
                        onClick={() => pickModel(k)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left text-sm hover:bg-accent/10 ${aiModel === k ? "bg-primary/10" : ""}`}
                      >
                        {k === "deep" ? <Brain className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> : <Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />}
                        <span>
                          <span className="block font-medium">{AI_MODELS[k].label}</span>
                          <span className="block text-xs text-muted-foreground">{AI_MODELS[k].hint}</span>
                        </span>
                        {aiModel === k && <span className="ml-auto text-xs font-semibold text-primary">✓</span>}
                      </button>
                    ))}
                    <p className="border-t border-border/60 px-4 py-2 text-[11px] text-muted-foreground">Deep uses Gemini Pro + web search — slower, more detailed.</p>
                  </div>
                </>
              )}
            </div>
            <button
              onClick={exportPdf}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border hover:bg-accent/10" aria-label="Export PDF"
            >
              <FileDown className="h-4 w-4" />
            </button>
            <button
              onClick={() => newThread()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" /> <span className="hidden sm:inline">New chat</span>
            </button>
          </div>
        </div>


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
              <button onClick={() => setSidebarOpen(false)} aria-label="Close" className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 space-y-4 lg:mt-0">
              <div>
                <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Start a new chat
                </div>
                <div className="grid gap-1.5">
                  {ROOMS.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => newThread(r.id)}
                      className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-muted"
                    >
                      <r.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="font-medium">{r.label}</span>
                    </button>
                  ))}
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
                              ? "bg-primary text-primary-foreground"
                              : "hover:bg-muted"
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
          <section className="flex h-[calc(100dvh-13rem)] min-h-[380px] flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/80 sm:h-[calc(100dvh-14rem)] sm:min-h-[500px]">
            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-5">
              {messages.length === 0 && !sending && (
                <EmptyHint activeRoom={activeThread?.room ?? "study-buddy"} onPick={(q) => setInput(q)} />
              )}
              {messages.map((m) => (
                <Bubble key={m.id} m={m} />
              ))}
              {sending && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Augur is thinking…
                </div>
              )}
            </div>

            {/* Composer */}
            <div className="border-t border-border/60 bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {pendingAttachment && (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs">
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
                      onClick={generateFlashcards}
                      className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-foreground hover:bg-accent/80"
                    >
                      ✨ Flashcards
                    </button>
                    <button
                      onClick={() => setPendingAttachment(null)}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label="Remove"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
              {isProfessor ? (
                <p className="mb-2 text-center text-[11px] text-muted-foreground">Professor Augur · mention a course code like CSC 201</p>
              ) : (
                <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1 sm:justify-center flex-nowrap">
                  {(Object.keys(CHAT_MODES) as ChatMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`shrink-0 rounded-full px-3 py-1.5 min-h-[32px] text-[11px] ${
                        mode === m ? "bg-primary text-primary-foreground" : "text-foreground/85 hover:bg-muted border border-border/60"
                      }`}
                    >
                      {CHAT_MODES[m]}
                    </button>
                  ))}
                  <span className="mx-1 h-3 w-px bg-border" />
                  <ReplyStylePicker value={replyStyle} onChange={setReplyStyle} />
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
                className="flex items-center gap-1 rounded-full border border-border bg-background px-2 py-1.5"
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
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted disabled:opacity-50"
                  aria-label="Attach"
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                </button>
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask Augur…"
                  rows={1}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                  className="max-h-[120px] flex-1 resize-none bg-transparent px-1 py-1.5 text-sm outline-none placeholder:text-muted-foreground/70"
                />
                <MicButton
                  disabled={sending}
                  onTranscript={(t) => setInput((cur) => (cur ? `${cur} ${t}` : t))}
                />
                <button
                  type="submit"
                  disabled={sending || (!input.trim() && !pendingAttachment)}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                  aria-label="Send"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

const STARTER_QUESTIONS: Record<string, string[]> = {
  "study-buddy": [
    "Explain CGPA calculation with an example",
    "What's MTH 101 usually about?",
    "Plan a 2-week revision for JAMB Physics",
    "How do I calculate my WAEC aggregate?",
    "Explain difference between variance and standard deviation",
    "Make me a daily study timetable for exam week",
  ],
  "professor": [
    "Explain photosynthesis in simple terms",
    "What is the difference between TCP and UDP?",
    "Summarise the causes of the Nigerian civil war",
    "Explain supply and demand with a Nigerian example",
    "How does a transformer work?",
    "What is osmosis and why does it matter?",
  ],
  "jamb-tutor": [
    "Give me 5 JAMB Chemistry MCQs on organic chem",
    "Explain the periodic table trends",
    "Quiz me on Mathematics probability",
    "Give me 5 JAMB Physics questions on motion",
    "Explain WAEC vs JAMB scoring",
    "Drill me on English comprehension passages",
  ],
  "essay-coach": [
    "Outline a 500-word essay on climate change in Nigeria",
    "Review this paragraph for clarity",
    "Give me a strong intro for my GST report",
    "Help me write a conclusion for a history essay",
    "Check my grammar in this paragraph",
    "Give me topic ideas for a persuasive essay",
  ],
};

function EmptyHint({ activeRoom, onPick }: { activeRoom: string; onPick?: (q: string) => void }) {
  const room = ROOMS.find((r) => r.id === activeRoom) ?? ROOMS[0];
  const [query, setQuery] = useState("");
  const activeSuggestions = STARTER_QUESTIONS[activeRoom] ?? STARTER_QUESTIONS["study-buddy"];
  const q = query.trim().toLowerCase();
  // When searching, look across ALL rooms' starter questions so anything is findable.
  const pool = q
    ? Object.values(STARTER_QUESTIONS).flat()
    : activeSuggestions;
  const suggestions = q
    ? [...new Set(pool.filter((s) => s.toLowerCase().includes(q)))]
    : activeSuggestions.slice(0, 3);

  return (
    <div className="mx-auto max-w-lg py-6 text-center sm:py-10">
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
        <room.icon className="h-6 w-6" />
      </div>
      <h2 className="font-display text-lg font-semibold">{room.label}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{room.desc}</p>
      <div className="mx-auto mt-5 flex max-w-sm items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1.5 focus-within:border-primary/60">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search starter questions…"
          aria-label="Search starter questions"
          className="min-h-[36px] flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {suggestions.map((s) => (
          <button key={s} onClick={() => onPick?.(s)} className="min-h-[40px] rounded-full border border-border bg-background/60 px-4 py-2 text-xs text-foreground/85 hover:border-primary/50 hover:text-foreground">
            {s}
          </button>
        ))}
        {q && suggestions.length === 0 && (
          <p className="w-full py-2 text-xs text-muted-foreground">
            No starter questions match “{query}” — try another word or just ask below.
          </p>
        )}
      </div>
    </div>
  );
}

// Renders assistant markdown-ish content with course-code chips
function renderContent(text: string) {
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
  return parts.map((p, i) =>
    p.t === "chip" ? (
      <span
        key={i}
        className="mx-0.5 inline-flex items-center rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary"
      >
        {p.v}
      </span>
    ) : (
      <span key={i}>{p.v}</span>
    ),
  );
}

function Bubble({ m }: { m: Message }) {
  const mine = m.role === "user";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm sm:max-w-[85%] sm:px-4 ${
          mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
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
        <div className="whitespace-pre-wrap break-words leading-relaxed">
          {cleanAugurText(m.content).split("\n").map((line, i) => (
            <div key={i}>{renderContent(line)}</div>
          ))}
        </div>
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
        {!mine && m.content.trim().length > 0 && <SpeakButton text={cleanAugurText(m.content)} />}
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
    <div className="rounded-xl border border-border/60 bg-card/40 p-3">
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
