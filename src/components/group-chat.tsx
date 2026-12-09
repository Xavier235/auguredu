import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { ChatBubble, ChatComposer, ChatHeader, DayDivider, dayLabel, formatMsgTime } from "@/components/chat-ui";
import { ProfileSheet } from "@/components/profile-sheet";
import { ArrowLeft } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { AvatarInitials, RoleBadge } from "@/components/chat-ui";
import { useAuth } from "@/hooks/use-auth";
import { resolveRole, type Role } from "@/lib/roles";

type Msg = {
  id: string;
  group_id: string;
  user_id: string;
  sender_name: string;
  body: string;
  image_url?: string | null;
  created_at: string;
};

function StudyRoomPanel({ groupId, userId, senderName }: { groupId: string; userId: string; senderName: string }) {
  const [on, setOn] = useState(false);
  const [left, setLeft] = useState(25 * 60);
  const [note, setNote] = useState("");
  const [posting, setPosting] = useState(false);
  useEffect(() => {
    try {
      setNote(localStorage.getItem(`auguredu_room_note_${groupId}`) ?? "");
    } catch {}
  }, [groupId]);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          setOn(false);
          toast.success("Focus session done — take a break");
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [on]);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  async function postNote() {
    const body = note.trim();
    if (!body || posting) return;
    setPosting(true);
    const { error } = await (supabase as any)
      .from("study_group_messages")
      .insert({ group_id: groupId, user_id: userId, sender_name: senderName, body: `📝 Study-room note:\n${body}` });
    setPosting(false);
    if (error) return toast.error(error.message);
    toast.success("Note posted to the room chat");
  }
  return (
    <div className="border-b border-border/60 bg-background/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold">Study room · Pomodoro</span>
        <span className="rounded-full border border-border px-3 py-1 text-xs font-semibold tabular-nums">
          {mm}:{ss}
        </span>
        <button onClick={() => { setLeft(25 * 60); setOn((v) => !v); }} className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
          {on ? "Pause 25-min focus" : "Start 25-min focus"}
        </button>
        <button onClick={() => { setOn(false); setLeft(25 * 60); }} className="rounded-full border border-border px-3 py-1 text-xs">
          Reset
        </button>
      </div>
      <textarea
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          try {
            localStorage.setItem(`auguredu_room_note_${groupId}`, e.target.value);
          } catch {}
        }}
        placeholder="Shared notes for the room — post it into chat so everyone sees it in real time"
        className="mt-2 w-full rounded-xl border border-border/60 bg-background/50 p-2 text-xs outline-none"
        rows={2}
      />
      <button onClick={postNote} disabled={!note.trim() || posting} className="mt-1 rounded-full border border-border px-3 py-1 text-xs disabled:opacity-50">
        {posting ? "Posting…" : "Post note into the room chat"}
      </button>
    </div>
  );
}

type Member = {
  user_id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  subscription_tier?: string | null;
};

export function GroupChat({
  groupId,
  userId,
  senderName,
  groupName,
  memberCount,
  fullScreen,
}: {
  groupId: string;
  userId: string;
  senderName: string;
  groupName?: string;
  memberCount?: number | null;
  fullScreen?: boolean;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [pendingImage, setPendingImage] = useState<{ file: File; preview: string; name: string } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const { user: meUser } = useAuth();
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
    const { error } = await (supabase as any).from("study_group_messages").select("image_url").limit(1);
    if (error && isImageColumnError(error.message)) {
      imageColumnRef.current = false;
      return false;
    }
    imageColumnRef.current = true;
    return true;
  };

  useEffect(() => {
    let alive = true;
    async function loadMembers() {
      setMembersLoading(true);
      try {
        const { data: memberRows } = await (supabase as any)
          .from("study_group_members")
          .select("user_id")
          .eq("group_id", groupId)
          .limit(100);
        const ids = [...new Set(((memberRows ?? []) as any[]).map((m: any) => m.user_id).filter(Boolean))];
        let resolved: Member[] = [];
        if (ids.length) {
          const { data: publicRows } = await (supabase as any)
            .from("profiles")
            .select("id, display_name, username, avatar_url, subscription_tier")
            .in("id", ids);
          const byId = new Map<string, Member>();
          for (const r of ((publicRows ?? []) as any[])) {
            byId.set(r.id, { user_id: r.id, display_name: r.display_name, username: r.username, avatar_url: r.avatar_url, subscription_tier: (r as any).subscription_tier ?? null });
          }
          resolved = ids.map((id: string) => byId.get(id) ?? { user_id: id, display_name: null, username: null, avatar_url: null });
          // Self first.
          resolved.sort((a, b) => Number(b.user_id === userId) - Number(a.user_id === userId));
        }
        if (alive) {
          setMembers(resolved);
          setMembersLoading(false);
        }
      } catch {
        if (alive) {
          setMembers([]);
          setMembersLoading(false);
        }
      }
    }
    loadMembers();
    return () => { alive = false; };
  }, [groupId, userId]);

  const memberName = (uid: string, fallback?: string) => {
    const m = members.find((x) => x.user_id === uid);
    if (m) return m.display_name || (m.username ? `@${m.username}` : fallback || "Student");
    return fallback || "Student";
  };
  const memberAvatar = (uid: string) => members.find((x) => x.user_id === uid)?.avatar_url ?? null;
  const memberRole = (uid: string): Role => {
    const m = members.find((x) => x.user_id === uid);
    if (uid === userId) return resolveRole({ email: meUser?.email, subscriptionTier: m?.subscription_tier });
    return resolveRole({ subscriptionTier: m?.subscription_tier });
  };

  const load = useCallback(async () => {
    try {
      await (supabase as any).from("notifications").update({ read_at: new Date().toISOString() })
        .eq("user_id", userId).in("href", [`/campus/chat/group-${groupId}`, `/campus#chat-group-${groupId}`]).is("read_at", null);
    } catch {}
    const { data, error } = await (supabase as any)
      .from("study_group_messages")
      .select("*")
      .eq("group_id", groupId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) toast.error(error.message);
    setMessages((data ?? []) as Msg[]);
    setLoading(false);
  }, [groupId, userId]);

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
          avatarUrl={memberAvatar(m.user_id)}
          imageUrl={m.image_url ?? null}
          groupedBefore={groupedBefore}
          groupedAfter={groupedAfter}
          showTime={!groupedAfter}
          onProfileClick={() => setProfileUserId(m.user_id)}
        />,
      );
    });
    return out;
  }, [messages, userId]);

  async function notifyMembers(body: string) {
    try {
      const { data: members } = await (supabase as any)
        .from("study_group_members")
        .select("user_id")
        .eq("group_id", groupId)
        .neq("user_id", userId);
      const ids = [...new Set(((members ?? []) as any[]).map((m: any) => m.user_id))].filter(Boolean);
      if (!ids.length) return;
      await (supabase as any).from("notifications").insert(
        ids.map((uid: string) => ({
          user_id: uid,
          kind: "chat",
          title: groupName ? `New message in ${groupName}` : "New group message",
          body: body ? `${senderName}: ${body.slice(0, 100)}` : `${senderName}: [Photo]`,
          href: `/campus/chat/group-${groupId}`,
        })),
      );
    } catch {}
  }

  function onImageSelect(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose a photo");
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

  async function send() {
    if (sending || uploadingImage) return;
    const body = text.trim();
    if (!body && !pendingImage) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.id) {
      toast.error("Not signed in — sign in again, then send");
      return;
    }
    setSending(true);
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
          imageUrl = null;
          warnPhotoFallbackOnce();
        }
        setUploadingImage(false);
      }
    }
    const baseRow = { group_id: groupId, user_id: user.id, sender_name: senderName, body } as any;
    const row = imageUrl ? { ...baseRow, image_url: imageUrl } as any : baseRow;
    let { error } = await (supabase as any)
      .from("study_group_messages")
      .insert(row);
    if (error && isImageColumnError(error.message)) {
      imageColumnRef.current = false;
      warnPhotoFallbackOnce();
      const r2 = await (supabase as any)
        .from("study_group_messages")
        .insert({ group_id: groupId, user_id: user.id, sender_name: senderName, body: body || "[Photo]" });
      if (!r2.error) {
        error = null;
      } else {
        error = r2.error;
      }
    }
    setSending(false);
    if (error) return toast.error(error.message);
    setText("");
    clearPendingImage();
    scrollBottom();
    void notifyMembers(body);
    // Clear group notification badge for sender (new + legacy hrefs).
    try {
      await (supabase as any).from("notifications").update({ read_at: new Date().toISOString() })
        .eq("user_id", userId).in("href", [`/campus/chat/group-${groupId}`, `/campus#chat-group-${groupId}`]).is("read_at", null);
    } catch {}
  }

  return (
    <>
    {profileUserId && <ProfileSheet userId={profileUserId} onClose={() => setProfileUserId(null)} />}
    <div className={`flex h-full w-full min-w-0 max-w-full flex-col overflow-hidden overflow-x-hidden rounded-[24px] border border-white/10 bg-[#111B21] ${fullScreen ? "min-h-0" : "min-h-[min(520px,60dvh)]"}`}>
      <div className="flex items-center">
        {fullScreen && (
          <Link to="/campus" aria-label="Back to Campus" className="ml-2 shrink-0 rounded-full p-1.5 hover:bg-muted">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <ChatHeader name={groupName ?? "Study group"} subtitle={typeof memberCount === "number" ? `${memberCount} member${memberCount === 1 ? "" : "s"}` : undefined} />
        </div>
      </div>
      <div className="border-b border-border/60 px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Members — tap a name for their profile</p>
        <div className="mt-1.5 flex gap-2 overflow-x-auto pb-1">
          {membersLoading ? (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Loading members</span>
          ) : members.length === 0 ? (
            <span className="text-xs text-muted-foreground">No member list yet — tap any message name to view a profile.</span>
          ) : (
            members.map((m) => (
              <button
                key={m.user_id}
                type="button"
                onClick={() => setProfileUserId(m.user_id)}
                aria-label={`View ${memberName(m.user_id)} profile`}
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-background/50 py-1 pl-1 pr-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                <AvatarInitials name={memberName(m.user_id)} size="sm" avatarUrl={m.avatar_url} />
                <span className="max-w-32 truncate">{memberName(m.user_id)}{m.user_id === userId ? " (You)" : ""}</span>
                <RoleBadge role={memberRole(m.user_id)} />
              </button>
            ))
          )}
        </div>
      </div>
      <StudyRoomPanel groupId={groupId} userId={userId} senderName={senderName} />
      <div
        ref={scrollerRef}
        className={`chat-scroll ${fullScreen ? "min-h-0" : "h-[min(520px,60dvh)]"} min-w-0 flex-1 space-y-1.5 overflow-x-hidden overflow-y-auto px-2 py-3 sm:px-3`}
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

      <ChatComposer
        value={text}
        onChange={setText}
        onSend={send}
        sending={sending || uploadingImage}
        placeholder="Type a message"
        onImageSelect={onImageSelect}
        imagePreview={pendingImage}
        onClearImage={clearPendingImage}
      />
    </div>
    </>
  );
}
