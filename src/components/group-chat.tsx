import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { ChatBubble, ChatComposer, ChatHeader, DayDivider, QuickReplies, dayLabel, formatMsgTime } from "@/components/chat-ui";

type Msg = {
  id: string;
  group_id: string;
  user_id: string;
  sender_name: string;
  body: string;
  created_at: string;
};

const QUICK_REPLIES = ["Let's fix a time", "I'll bring past questions", "Done for today"];

export function GroupChat({
  groupId,
  userId,
  senderName,
  groupName,
}: {
  groupId: string;
  userId: string;
  senderName: string;
  groupName?: string;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await (supabase as any)
      .from("study_group_messages")
      .select("*")
      .eq("group_id", groupId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) toast.error(error.message);
    setMessages((data ?? []) as Msg[]);
    setLoading(false);
  }, [groupId]);

  useEffect(() => {
    setMessages([]);
    setLoading(true);
    load();
    const channel = supabase
      .channel(`group-chat-${groupId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "study_group_messages", filter: `group_id=eq.${groupId}` },
        (payload) => {
          setMessages((prev) =>
            prev.some((m) => m.id === (payload.new as Msg).id) ? prev : [...prev, payload.new as Msg],
          );
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, load]);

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
      const mine = m.user_id === userId;
      const prev = messages[i - 1];
      const next = messages[i + 1];
      const groupedBefore = !!prev && prev.user_id === m.user_id && dayLabel(prev.created_at) === day;
      const groupedAfter = !!next && next.user_id === m.user_id && dayLabel(next.created_at) === day;
      out.push(
        <ChatBubble
          key={m.id}
          mine={mine}
          name={m.sender_name}
          body={m.body}
          time={formatMsgTime(m.created_at)}
          groupedBefore={groupedBefore}
          groupedAfter={groupedAfter}
          showTime={!groupedAfter}
        />,
      );
    });
    return out;
  }, [messages, userId]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const { error } = await (supabase as any)
      .from("study_group_messages")
      .insert({ group_id: groupId, user_id: userId, sender_name: senderName, body });
    setSending(false);
    if (error) return toast.error(error.message);
    setText("");
    scrollBottom();
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-background/50">
      <ChatHeader name={groupName ?? "Study group"} />
      <div
        ref={scrollerRef}
        className="chat-scroll h-[420px] space-y-1.5 overflow-y-auto px-3 py-3 sm:h-[480px]"
      >
        {loading ? (
          <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Loading messages
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
            <p className="text-sm font-medium">No messages yet</p>
            <p className="text-xs text-muted-foreground">Say hello and agree on what to read today.</p>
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
        placeholder="Message your group"
      />
    </div>
  );
}
