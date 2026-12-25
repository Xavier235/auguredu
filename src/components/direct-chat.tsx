import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import { ChatBubble, ChatComposer, ChatHeader, DayDivider, dayLabel, formatMsgTime } from "@/components/chat-ui";
import { ProfileSheet } from "@/components/profile-sheet";
import type { Role } from "@/lib/roles";
import { useServerFn } from "@tanstack/react-start";
import { checkChatMessage, getMyChatBanStatus } from "@/lib/moderation.functions";
import { chatBanBannerText, isTextBlockedByModeration, type ChatBanStatus } from "@/lib/moderation";

type Msg = { id: string; sender_id: string; recipient_id: string; body: string; image_url?: string | null; created_at: string; read_at?: string | null };

/** One to one chat between discoverable campus students. */
export function DirectChat({
  userId,
  peerId,
  peerLabel,
  peerUsername,
  peerAvatarUrl,
  peerRole,
  peerLastSeenAt,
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
  /** Peer profiles.last_seen_at heartbeat for the header presence line. */
  peerLastSeenAt?: string | null;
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
  const [pendingImage, setPendingImage] = useState<{ file: File; preview: string; name: string } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const imageColumnRef = useRef<boolean | null>(null);
  const imageWarnedRef = useRef(false);
  const warnPhotoFallbackOnce = () => {
    if (!imageWarnedRef.current) {
      imageWarnedRef.current = true;
      toast.warning("Photos need one DB update — message sent as text");
    }
  };
  const isImageColumnError = (msg?: string | null) => /image_url|does not exist|schema cache|column/i.test(msg ?? "");
  const probeImageColumn = async (): Promise<boolean> => {
    if (imageColumnRef.current !== null) return imageColumnRef.current;
    const { error } = await supabase.from("direct_messages").select("image_url").limit(1);
    if (error && isImageColumnError(error.message)) {
      imageColumnRef.current = false;
      return false;
    }
    // Any other error (RLS/transient) — assume column exists, don't block photos
    imageColumnRef.current = true;
    return true;
  };

  const checkMsg = useServerFn(checkChatMessage);
  const getBan = useServerFn(getMyChatBanStatus);
  const [banStatus, setBanStatus] = useState<ChatBanStatus | null>(null);
  // Header presence follows the peer heartbeat live: seed from the
  // parent's profile load, then track UPDATEs on the peer's profiles
  // row. A 30s tick re-derives the label locally so a peer who simply
  // closes their tab flips to "Not active now" without any new event.
  const [livePeerLastSeenAt, setLivePeerLastSeenAt] = useState<string | null | undefined>(peerLastSeenAt);
  const [, setPresenceTick] = useState(0);
  useEffect(() => { setLivePeerLastSeenAt(peerLastSeenAt); }, [peerLastSeenAt]);
  useEffect(() => {
    const id = setInterval(() => setPresenceTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!peerId) return;
    const ch = (supabase as any)
      .channel(`dm-presence-${peerId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${peerId}` },
        (payload: any) => {
          if (payload?.new && "last_seen_at" in payload.new) {
            setLivePeerLastSeenAt(payload.new.last_seen_at ?? null);
          }
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [peerId]);
  const refreshBan = async () => {
    try {
      const st = await getBan({});
      setBanStatus(st as ChatBanStatus);
      return st as ChatBanStatus;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    void refreshBan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const load = useCallback(async () => {
    // Mark incoming messages as read so unread badges clear.
    await supabase.from("direct_messages").update({ read_at: new Date().toISOString() } as any).eq("sender_id", peerId).eq("recipient_id", userId).is("read_at", null);
    // Opening this chat also clears its bell notifications (new +
    // legacy hrefs) — without this, opened DMs stayed counted
    // unread on the bell until a card was tapped.
    try { await (supabase as any).from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).in("href", [`/campus/chat/dm-${peerId}`, `/campus#chat-dm-${peerId}`]).is("read_at", null); } catch {}
    const filterOr = `and(sender_id.eq.${userId},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${userId})`;
    let { data, error } = await supabase
      .from("direct_messages")
      .select("id, sender_id, recipient_id, body, image_url, created_at, read_at")
      .or(filterOr)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error && isImageColumnError(error.message)) {
      imageColumnRef.current = false;
      const retry = await supabase
        .from("direct_messages")
        .select("id, sender_id, recipient_id, body, created_at, read_at")
        .or(filterOr)
        .order("created_at", { ascending: true })
        .limit(200);
      data = retry.data as any;
      error = retry.error;
    }
    if (error) toast.error(error.message);
    const loadedRows = ((data ?? []) as any[]).map((m: any) => ({ image_url: null, ...m })) as Msg[];
    // Hide already-sent 18+ text until the owner sweep unsends it for good.
    setMessages(loadedRows.filter((m) => !isTextBlockedByModeration(m.body ?? "")));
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
          if (m.sender_id === peerId || peerId === userId) {
            if (isTextBlockedByModeration(m.body ?? "")) return;
            // A message arriving while this chat is open and visible
            // is being read now: mark it read in the DB and clear its
            // bell notification, or it stays counted unread after
            // closing. Hidden tabs skip this; the visibility catch-up
            // below (and load() on reopen) marks them on return.
            const seenNow = m.sender_id !== userId && !(typeof document !== "undefined" && document.hidden);
            const stamped = seenNow ? { ...m, read_at: m.read_at ?? new Date().toISOString() } : m;
            setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, stamped]));
            if (seenNow) {
              void (async () => {
                try { await supabase.from("direct_messages").update({ read_at: stamped.read_at } as any).eq("id", m.id).is("read_at", null); } catch {}
                try { await (supabase as any).from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).in("href", [`/campus/chat/dm-${peerId}`, `/campus#chat-dm-${peerId}`]).is("read_at", null); } catch {}
              })();
            }
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "direct_messages", filter: `sender_id=eq.${userId}` },
        (p) => {
          const u = p.new as Msg;
          if (u.read_at) {
            setMessages((prev) => prev.map((x) => (x.id === u.id ? { ...x, read_at: u.read_at } : x)));
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "direct_messages", filter: `recipient_id=eq.${userId}` },
        (p) => {
          const old = p.old as Msg;
          if (old?.id) setMessages((prev) => prev.filter((x) => x.id !== old.id));
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "direct_messages", filter: `sender_id=eq.${userId}` },
        (p) => {
          const old = p.old as Msg;
          if (old?.id) setMessages((prev) => prev.filter((x) => x.id !== old.id));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load, userId, peerId]);

  // Returning to a visible tab with this chat open counts as
  // reading: clear anything that arrived while the tab was hidden.
  useEffect(() => {
    function onVis() {
      if (document.hidden) return;
      const nowIso = new Date().toISOString();
      void (async () => {
        try { await supabase.from("direct_messages").update({ read_at: nowIso } as any).eq("sender_id", peerId).eq("recipient_id", userId).is("read_at", null); } catch {}
        try { await (supabase as any).from("notifications").update({ read_at: nowIso }).eq("user_id", userId).in("href", [`/campus/chat/dm-${peerId}`, `/campus#chat-dm-${peerId}`]).is("read_at", null); } catch {}
      })();
      if (peerId !== userId) {
        setMessages((prev) => prev.map((x) => (x.sender_id === peerId && !x.read_at ? { ...x, read_at: nowIso } : x)));
      }
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [userId, peerId]);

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
      const isMine = m.sender_id === userId;
      const isLastMine = isMine && !messages.slice(i + 1).some((x) => x.sender_id === userId);
      out.push(
        <ChatBubble
          key={m.id}
          mine={isMine}
          name={peerLabel}
          body={m.body}
          time={formatMsgTime(m.created_at)}
          avatarUrl={m.sender_id === userId ? undefined : peerAvatarUrl}
          imageUrl={m.image_url ?? null}
          groupedBefore={groupedBefore}
          groupedAfter={groupedAfter}
          showTime={!groupedAfter}
          onProfileClick={m.sender_id === userId ? undefined : () => setProfileOpen(true)}
          receipt={isMine ? (m.read_at ? "seen" : "sent") : undefined}
          seenText={isLastMine && m.read_at && peerId !== userId ? "Seen" : undefined}
        />,
      );
    });
    return out;
  }, [messages, userId, peerLabel, peerAvatarUrl]);

  function onImageSelect(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("Choose a photo");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Photo too large (max 10 MB)");
      return;
    }
    if (pendingImage) URL.revokeObjectURL(pendingImage.preview);
    setPendingImage({ file, preview: URL.createObjectURL(file), name: file.name });
  }

  function clearPendingImage() {
    if (pendingImage) URL.revokeObjectURL(pendingImage.preview);
    setPendingImage(null);
  }

  /** Upload to the public campus-images bucket and return its public URL. */
  async function uploadImage(file: File): Promise<string> {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage
      .from("campus-images")
      .upload(path, file, { upsert: false, contentType: file.type || "image/jpeg" });
    if (error) throw error;
    const url = supabase.storage.from("campus-images").getPublicUrl(path).data.publicUrl;
    if (!url) throw new Error("Could not get a link for your photo");
    return url;
  }

  /** Remove an uploaded campus-images object (used when moderation blocks it). */
  async function deleteCampusImage(url: string) {
    const marker = "/campus-images/";
    const idx = url.indexOf(marker);
    if (idx < 0) return;
    const path = decodeURIComponent(url.slice(idx + marker.length).split("?")[0]);
    try {
      await supabase.storage.from("campus-images").remove([path]);
    } catch {}
  }

  async function send() {
    if (sending || uploadingImage) return;
    const body = text.trim();
    if (!body && !pendingImage) return;
    if (banStatus?.banned) {
      toast.error(chatBanBannerText(banStatus) ?? "You are banned from chat");
      return;
    }
    // Defensive: must be signed in in Supabase, otherwise RLS rejects the row.
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.id) {
      toast.error("Not signed in — sign in again, then send");
      return;
    }
    const senderId = user.id;
    setSending(true);
    // Probe before upload: if column (or later bucket) missing, send text only, never fail the message.
    const hasPhotoColumn = await probeImageColumn();
    let imageUrl: string | null = null;
    if (pendingImage) {
      if (!hasPhotoColumn) {
        warnPhotoFallbackOnce();
      } else {
        setUploadingImage(true);
        try {
          imageUrl = await uploadImage(pendingImage.file);
        } catch (e: any) {
          const msg = e?.message ?? "";
          // Bucket missing or any upload error: fall back to text, never block send.
          imageUrl = null;
          warnPhotoFallbackOnce();
        }
        setUploadingImage(false);
      }
    }
    // Server moderation gate: 18+ text/pictures block here and record a
    // strike (week -> month -> permanent chat ban). Text stays in the box
    // for editing; an explicit picture is cleared and its upload deleted.
    try {
      const verdict: any = await checkMsg({
        data: { source: "direct", text: body || undefined, imageUrl: imageUrl ?? undefined },
      });
      if (!verdict?.allowed) {
        if (imageUrl) await deleteCampusImage(imageUrl);
        if (verdict?.category === "explicit_image") clearPendingImage();
        setSending(false);
        await refreshBan();
        toast.error(verdict?.message ?? "Blocked by chat moderation");
        return;
      }
    } catch {
      setSending(false);
      if (imageUrl) await deleteCampusImage(imageUrl);
      toast.error("Couldn't check safety — try again");
      return;
    }
    const baseRow = {
      sender_id: senderId,
      recipient_id: peerId,
      body: body.slice(0, 2000),
      sender_name: senderName,
    } as any;
    const row = imageUrl ? { ...baseRow, image_url: imageUrl } as any : baseRow;
    const selectCols = imageUrl
      ? "id, sender_id, recipient_id, body, image_url, created_at"
      : "id, sender_id, recipient_id, body, created_at";
    let { data, error } = await supabase.from("direct_messages").insert(row)
      .select(selectCols)
      .single();
    if (error && isImageColumnError(error.message)) {
      imageColumnRef.current = false;
      warnPhotoFallbackOnce();
      const fallback = { ...baseRow, body: body ? body.slice(0, 2000) : "[Photo]" } as any;
      const r2 = await supabase
        .from("direct_messages")
        .insert(fallback)
        .select("id, sender_id, recipient_id, body, created_at, read_at")
        .single();
      if (!r2.error) {
        data = { ...(r2.data as any), image_url: null } as any;
        error = null;
      } else {
        error = r2.error;
      }
    }
    setSending(false);
    if (error) return toast.error(error.message);
    setText("");
    clearPendingImage();
    setMessages((prev) => [...prev, data as Msg]);
    scrollBottom();
    // The recipient's notification is created by the DB trigger
    // (notify_direct_message, migration 20261221160000): a sender
    // cannot insert a notifications row for the peer (RLS
    // auth.uid() = user_id), so the old client insert silently
    // failed and only the trigger row (deep link + preview) lands.
    // Self-DM skipping lives in the trigger too.
    // Clear notification badge for our own view (new + legacy hrefs).
    try { await (supabase as any).from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).in("href", [`/campus/chat/dm-${peerId}`, `/campus#chat-dm-${peerId}`]).is("read_at", null); } catch {}
  }

  return (
    <>
    {profileOpen && <ProfileSheet userId={peerId} onClose={() => setProfileOpen(false)} />}
    <div className={`flex h-full w-full min-w-0 max-w-full flex-col overflow-hidden overflow-x-hidden rounded-[24px] border border-border bg-card ${fullScreen ? "min-h-0" : "min-h-[min(520px,60dvh)]"}`}>
      <div className="flex items-center">
        {/* No inner back arrow here: the full-screen thread page already
            shows the labelled "Campus" pill above this panel (21/12,
            Debola: "remove one back button"). One way back, clearly
            labelled, is enough. */}
        <div className="min-w-0 flex-1">
          <ChatHeader
            name={peerId === userId ? "You" : peerLabel}
            subtitle={peerId === userId ? "Notes to self" : peerUsername ? `@${peerUsername}` : undefined}
            avatarUrl={peerAvatarUrl}
            role={peerRole}
            presenceLastSeenAt={peerId === userId ? (livePeerLastSeenAt ?? new Date().toISOString()) : (livePeerLastSeenAt ?? null)}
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
        className={`chat-scroll ${fullScreen ? "min-h-0" : "h-[min(520px,60dvh)]"} min-w-0 flex-1 space-y-1.5 overflow-x-hidden overflow-y-auto px-2 py-3 sm:px-3`}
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

      {banStatus?.banned ? (
        <div role="alert" className="border-t border-red-500/40 bg-red-500/10 px-3 py-2 text-center text-xs font-medium text-red-700 dark:text-red-200">
          {chatBanBannerText(banStatus)}
        </div>
      ) : null}
      <ChatComposer
        value={text}
        onChange={setText}
        onSend={send}
        sending={sending || uploadingImage}
        placeholder={banStatus?.banned ? "Chat is banned" : "Type a message"}
        disabled={!!banStatus?.banned}
        onImageSelect={onImageSelect}
        imagePreview={pendingImage}
        onClearImage={clearPendingImage}
      />
    </div>
    </>
  );
}
