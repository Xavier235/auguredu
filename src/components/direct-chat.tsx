import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import { ChatBubble, ChatComposer, ChatHeader, DayDivider, dayLabel, formatMsgTime } from "@/components/chat-ui";
import { ProfileSheet } from "@/components/profile-sheet";
import { ArrowLeft } from "lucide-react";
import type { Role } from "@/lib/roles";
import { Link } from "@tanstack/react-router";

type Msg = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string };

/** One to one chat between discoverable campus students. */
export function DirectChat({
  userId,
  peerId,
  peerLabel,
  peerUsername,
  peerAvatarUrl,
  peerRole,
  senderName,
  fullScreen,
  onClose,
  onBack,
}: {
  userId: string;
  peerId: string;
  peerLabel: string;
  peerUsername?: string;
  peerAvatarUrl?: string | null;
  peerRole?: Role;
  senderName: string;
  fullScreen?: boolean;
  onClose: () => void;
  onBack?: () => void;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    // Mark incoming messages as read so unread badges clear.
    await supabase.from("direct_messages").update({ read_at: new Date().toISOString() } as any).eq("sender_id", peerId).eq("recipient_id", userId).is("read_at", null);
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
          // Dedupe: self-DM echoes back to the sender too.
          if (m.sender_id === peerId || peerId === userId) setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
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
          avatarUrl={m.sender_id === userId ? undefined : peerAvatarUrl}
          groupedBefore={groupedBefore}
          groupedAfter={groupedAfter}
          showTime={!groupedAfter}
          onProfileClick={m.sender_id === userId ? undefined : () => setProfileOpen(true)}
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
    // Notify the recipient with a deep-link back to this chat.
    // Self-DM (notes to self) sends no notification and never counts unread.
    if (peerId !== userId) {
      try {
        await (supabase as any).from("notifications").insert({
          user_id: peerId,
          kind: "chat",
          title: `New message from ${senderName}`,
          body: body.slice(0, 120),
          href: `/campus/chat/dm-${userId}`,
        });
      } catch {}
    }
    // Clear notification badge for our own view (new + legacy hrefs).
    try { await (supabase as any).from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).in("href", [`/campus/chat/dm-${peerId}`, `/campus#chat-dm-${peerId}`]).is("read_at", null); } catch {}
  }

  return (
    <>
    {profileOpen && <ProfileSheet userId={peerId} onClose={() => setProfileOpen(false)} />}
    <div className={`flex h-full ${fullScreen ? "min-h-0" : "min-h-[520px]"} flex-col overflow-hidden rounded-[24px] border border-white/10 bg-[#111B21]`}>
      <div className="flex items-center">
        {fullScreen && (
          <Link to="/campus" aria-label="Back to Campus" className="ml-2 shrink-0 rounded-full p-1.5 hover:bg-muted">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <ChatHeader
            name={peerId === userId ? "You" : peerLabel}
            subtitle={peerId === userId ? "Notes to self" : peerUsername ? `@${peerUsername}` : undefined}
            avatarUrl={peerAvatarUrl}
            role={peerRole}
            onProfileClick={() => setProfileOpen(true)}
          />
        </div>
        {!fullScreen && (
          <button onClick={onClose} aria-label="Close chat" className="mr-2 shrink-0 rounded-full p-1.5 hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div
        ref={scrollerRef}
        className={`chat-scroll ${fullScreen ? "min-h-0" : "h-[520px]"} flex-1 space-y-1.5 overflow-y-auto px-3 py-3`}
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

      <ChatComposer
        value={text}
        onChange={setText}
        onSend={send}
        sending={sending}
        placeholder="Type a message"
      />
    </div>
    </>
  );
}
