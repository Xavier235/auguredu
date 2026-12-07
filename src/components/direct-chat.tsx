import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import { ChatBubble, ChatComposer, ChatHeader, DayDivider, QuickReplies, dayLabel, formatMsgTime } from "@/components/chat-ui";

type Msg = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string };

const QUICK_REPLIES = ["Hello! When are you free?", "Let's plan a study session", "I'll bring past questions"];

/** One to one chat between discoverable campus students. */
export function DirectChat({
  userId,
  peerId,
  peerLabel,
  peerUsername,
  senderName,
  onClose,
}: {
  userId: string;
  peerId: string;
  peerLabel: string;
  peerUsername?: string;
  senderName: string;
  onClose: () => void;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("direct_messages")
      .select("id, sender_id, recipient_id, body, created_at")
      .or(
        `and(sender_id.eq.${userId},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${userId})`,
      )
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) toast.error(error.message);
    setMessages((data ?? []) as Msg[]);
    setLoading(false);
  }, [userId, peerId]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`dm-${[userId, peerId].sort().join("-")}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "direct_messages", filter: `recipient_id=eq.${userId}` },
        (p) => {
          const m = p.new as Msg;
          if (m.sender_id === peerId) setMessages((prev) => [...prev, m]);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load, userId, peerId]);

  const scrollBottom = useCallback(() => {
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    scrollBottom();
  }, [messages.length, scrollBottom]);

  const rendered = useMemo(() => {
    const out: React.ReactNode[] = [];
    let lastDay = "";
    messages.forEach((m, i) => {
      const day = dayLabel(m.created_at);
      if (day !== lastDay) {
        out.push(<DayDivider key={`day-${day}-${m.id}`} label={day} />);
        lastDay = day;
      }
      const prev = messages[i - 1];
      const next = messages[i + 1];
      const groupedBefore = !!prev && prev.sender_id === m.sender_id && dayLabel(prev.created_at) === day;
      const groupedAfter = !!next && next.sender_id === m.sender_id && dayLabel(next.created_at) === day;
      out.push(
        <ChatBubble
          key={m.id}
          mine={m.sender_id === userId}
          name={peerLabel}
          body={m.body}
          time={formatMsgTime(m.created_at)}
          groupedBefore={groupedBefore}
          groupedAfter={groupedAfter}
          showTime={!groupedAfter}
        />,
      );
    });
    return out;
  }, [messages, userId, peerLabel]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const { data, error } = await supabase
      .from("direct_messages")
      .insert({ sender_id: userId, recipient_id: peerId, body: body.slice(0, 2000), sender_name: senderName })
      .select("id, sender_id, recipient_id, body, created_at")
      .single();
    setSending(false);
    if (error) return toast.error(error.message);
    setText("");
    setMessages((prev) => [...prev, data as Msg]);
    scrollBottom();
  }

  return (
    <div className="mt-3 flex flex-col overflow-hidden rounded-2xl border border-border bg-card/80">
      <div className="flex items-center">
        <div className="min-w-0 flex-1">
          <ChatHeader name={peerLabel} subtitle={peerUsername ? `@${peerUsername}` : undefined} />
        </div>
        <button onClick={onClose} aria-label="Close chat" className="mr-2 shrink-0 rounded-full p-1.5 hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        ref={scrollerRef}
        className="chat-scroll h-[360px] space-y-1.5 overflow-y-auto px-3 py-3 sm:h-[420px]"
      >
        {loading ? (
          <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading messages
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
            <p className="text-sm font-medium">Start the conversation</p>
            <p className="text-xs text-muted-foreground">Say hello and plan a reading session.</p>
          </div>
        ) : (
          rendered
        )}
        <div ref={endRef} />
      </div>

      <div className="px-3 pb-1 pt-1">
        <QuickReplies items={QUICK_REPLIES} onPick={(t) => setText(t)} />
      </div>

      <ChatComposer
        value={text}
        onChange={setText}
        onSend={send}
        sending={sending}
        placeholder="Type a message"
      />
    </div>
  );
}
