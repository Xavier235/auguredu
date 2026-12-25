import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { ChatBubble, ChatComposer, ChatHeader, DayDivider, dayLabel, formatMsgTime } from "@/components/chat-ui";
import { ProfileSheet } from "@/components/profile-sheet";
import { AvatarInitials, RoleBadge } from "@/components/chat-ui";
import { useAuth } from "@/hooks/use-auth";
import { resolveRole, type Role } from "@/lib/roles";
import { useServerFn } from "@tanstack/react-start";
import { checkChatMessage, getMyChatBanStatus } from "@/lib/moderation.functions";
import { chatBanBannerText, isTextBlockedByModeration, type ChatBanStatus } from "@/lib/moderation";

type Msg = {
  id: string;
  group_id: string;
  user_id: string;
  sender_name: string;
  body: string;
  image_url?: string | null;
  created_at: string;
};

function StudyRoomPanel({ groupId, userId, senderName, groupName, onPosted }: { groupId: string; userId: string; senderName: string; groupName?: string; onPosted?: (m: Msg) => void }) {
  const checkMsg = useServerFn(checkChatMessage);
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
    try {
      const verdict: any = await checkMsg({ data: { source: "group", text: body } });
      if (!verdict?.allowed) {
        setPosting(false);
        toast.error(verdict?.message ?? "Blocked by chat moderation");
        return;
      }
    } catch {
      setPosting(false);
      toast.error("Couldn't check safety — try again");
      return;
    }
    const { data, error } = await (supabase as any)
      .from("study_group_messages")
      .insert({ group_id: groupId, user_id: userId, sender_name: senderName, body: `📝 Study-room note:\n${body}` })
      .select("*")
      .single();
    setPosting(false);
    if (error) return toast.error(error.message);
    if (data) onPosted?.(data as Msg);
    // Member notifications for this note are created by the DB
    // trigger on study_group_messages (notify_group_message): a
    // sender cannot insert notifications rows for other members
    // (RLS auth.uid() = user_id), so no client insert is needed.
    // Posted — clear the shared-notes box (and its saved draft) so the
    // note does not sit in the textbox ready to post again. Failures
    // above return early and keep the text for retry.
    setNote("");
    try {
      localStorage.removeItem(`auguredu_room_note_${groupId}`);
    } catch {}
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
      <textarea aria-label="Shared notes for the room"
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


function GroupSettingsPanel({ groupId, userId, groupName, ownerId, onNameChange, onLeave, onPictureChange }: { groupId: string; userId: string; groupName: string; ownerId: string | null; onNameChange: (v: string) => void; onLeave: () => void; onPictureChange: (url: string) => void }) {
  const [name, setName] = useState(groupName);
  const [muted, setMuted] = useState(() => { try { return (JSON.parse(localStorage.getItem("auguredu_campus_muted_v1") ?? "[]") as string[]).includes(`group-${groupId}`); } catch { return false; } });
  const [busy, setBusy] = useState(false);
  const checkMsg = useServerFn(checkChatMessage);
  const isOwner = ownerId === userId;
  async function saveName() {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const { error } = await (supabase as any).from("study_groups").update({ name: name.trim() }).eq("id", groupId);
      if (error) { toast.error(error.message); } else { onNameChange(name.trim()); toast.success("Group name updated"); }
    } finally { setBusy(false); }
  }
  async function toggleMute() {
    const next = !muted;
    setMuted(next);
    try {
      const raw = JSON.parse(localStorage.getItem("auguredu_campus_muted_v1") ?? "[]") as string[];
      const set = new Set(raw);
      if (next) set.add(`group-${groupId}`); else set.delete(`group-${groupId}`);
      localStorage.setItem("auguredu_campus_muted_v1", JSON.stringify([...set]));
    } catch {}
  }
  async function leave() {
    if (busy) return;
    if (!window.confirm("Leave this group?")) return;
    setBusy(true);
    try {
      await (supabase as any).from("study_group_members").delete().eq("group_id", groupId).eq("user_id", userId);
      toast.success("Left group");
      onLeave();
    } finally { setBusy(false); }
  }
  async function removeGroup() {
    if (!isOwner || busy) return;
    if (!window.confirm("Delete this group for everyone?")) return;
    setBusy(true);
    try {
      const { error } = await (supabase as any).from("study_groups").delete().eq("id", groupId);
      if (error) toast.error(error.message); else toast.success("Group deleted");
    } finally { setBusy(false); }
  }
  async function changePic(file: File) {
    if (!file.type.startsWith("image/")) return;
    setBusy(true);
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${userId}/groups/${groupId}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("campus-images").upload(path, file, { upsert: true, contentType: file.type || "image/jpeg" });
      if (upErr) throw upErr;
      const url = supabase.storage.from("campus-images").getPublicUrl(path).data.publicUrl;
      // A group picture is visible to every member, so it goes through the
      // same 18+ picture check before it can be saved.
      let verdict: any = null;
      try {
        verdict = await checkMsg({ data: { source: "group", imageUrl: url } });
      } catch {
        verdict = null;
      }
      if (!verdict?.allowed) {
        try { await supabase.storage.from("campus-images").remove([path]); } catch {}
        toast.error(verdict?.message ?? "We could not check that picture, so it was not saved.");
        return;
      }
      const { error } = await (supabase as any).from("study_groups").update({ picture_url: url }).eq("id", groupId);
      if (error) toast.error(error.message); else { onPictureChange(url); toast.success("Group picture updated"); }
    } catch (e: any) { toast.error(e?.message ?? "Could not update picture"); }
    finally { setBusy(false); }
  }
  return (
    <div className="border-b border-border/60 bg-background/60 p-3">
      <p className="text-xs font-semibold">Group settings</p>
      <div className="mt-2 space-y-2">
        {isOwner && (
          <div className="flex items-center gap-2">
            <input aria-label="Group name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none" />
            <button type="button" onClick={saveName} disabled={busy} className="rounded-full bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50">Save</button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {isOwner && <label className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent">
            Change picture
            <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void changePic(f); e.target.value = ""; }} />
          </label>}
          <button type="button" onClick={toggleMute} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent">{muted ? "Unmute" : "Mute"}</button>
          <a href="/campus" className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent">Add members (Campus → Groups)</a>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={leave} disabled={busy} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-red-500 disabled:opacity-50">Leave group</button>
          {isOwner && <button type="button" onClick={removeGroup} disabled={busy} className="rounded-full border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-500 disabled:opacity-50">Delete group</button>}
        </div>
      </div>
    </div>
  );
}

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
  const [readMap, setReadMap] = useState<Record<string, string>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [groupOwnerId, setGroupOwnerId] = useState<string | null>(null);
  const [groupPictureUrl, setGroupPictureUrl] = useState<string | null>(null);
  const [groupNameLocal, setGroupNameLocal] = useState<string>(groupName ?? "");
  const { user: meUser } = useAuth();
  const checkMsg = useServerFn(checkChatMessage);
  const getBan = useServerFn(getMyChatBanStatus);
  const [banStatus, setBanStatus] = useState<ChatBanStatus | null>(null);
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

  const appendMessage = useCallback((incoming: Msg) => {
    if (!incoming?.id || isTextBlockedByModeration(incoming.body ?? "")) return;
    setMessages((prev) =>
      prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming],
    );
  }, []);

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
    // Hide already-sent 18+ text until the owner sweep unsends it for good.
    setMessages(((data ?? []) as Msg[]).filter((m) => !isTextBlockedByModeration(m.body ?? "")));
    // Read receipts: fetch per-member last_read_at + mark ourselves read.
    try {
      const nowIso = new Date().toISOString();
      const { data: reads } = await (supabase as any)
        .from("study_group_reads")
        .select("user_id, last_read_at")
        .eq("group_id", groupId)
        .limit(100);
      const map: Record<string, string> = {};
      for (const r of ((reads ?? []) as any[])) {
        if (r?.user_id && r?.last_read_at) map[r.user_id] = r.last_read_at;
      }
      setReadMap(map);
      await (supabase as any)
        .from("study_group_reads")
        .upsert({ group_id: groupId, user_id: userId, last_read_at: nowIso }, { onConflict: "group_id,user_id" });
      setReadMap((prev) => ({ ...prev, [userId]: nowIso }));
      const { data: grp } = await (supabase as any).from("study_groups").select("created_by, name, picture_url").eq("id", groupId).maybeSingle();
      if (grp) {
        setGroupOwnerId((grp as any).created_by ?? null);
        if ((grp as any).name) setGroupNameLocal((grp as any).name);
        setGroupPictureUrl((grp as any).picture_url ?? null);
      }
    } catch {}
    setLoading(false);
  }, [groupId, userId]);

  // Returning to a visible tab with this group open counts as
  // reading: clear notifications and advance last_read_at.
  useEffect(() => {
    function onVis() {
      if (document.hidden) return;
      const nowIso = new Date().toISOString();
      void (async () => {
        try {
          await (supabase as any).from("notifications").update({ read_at: nowIso })
            .eq("user_id", userId).in("href", [`/campus/chat/group-${groupId}`, `/campus#chat-group-${groupId}`]).is("read_at", null);
        } catch {}
        try {
          await (supabase as any).from("study_group_reads").upsert({ group_id: groupId, user_id: userId, last_read_at: nowIso }, { onConflict: "group_id,user_id" });
          setReadMap((prev) => ({ ...prev, [userId]: nowIso }));
        } catch {}
      })();
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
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
          const incoming = payload.new as Msg;
          appendMessage(incoming);
          // A group message arriving while this group is open and
          // visible is being read now: clear its bell notification
          // and advance our last_read_at, or it stays counted unread
          // after closing. Hidden tabs skip this; the visibility
          // catch-up below (and load() on reopen) marks them then.
          if (incoming?.id && incoming.user_id && incoming.user_id !== userId && !(typeof document !== "undefined" && document.hidden)) {
            const nowIso = new Date().toISOString();
            setReadMap((prev) => ({ ...prev, [userId]: nowIso }));
            void (async () => {
              try {
                await (supabase as any).from("notifications").update({ read_at: nowIso })
                  .eq("user_id", userId).in("href", [`/campus/chat/group-${groupId}`, `/campus#chat-group-${groupId}`]).is("read_at", null);
              } catch {}
              try {
                await (supabase as any).from("study_group_reads").upsert({ group_id: groupId, user_id: userId, last_read_at: nowIso }, { onConflict: "group_id,user_id" });
              } catch {}
            })();
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "study_group_reads", filter: `group_id=eq.${groupId}` },
        (p) => {
          const r = p.new as any;
          if (r?.user_id && r?.last_read_at) setReadMap((prev) => ({ ...prev, [r.user_id]: r.last_read_at }));
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "study_group_reads", filter: `group_id=eq.${groupId}` },
        (p) => {
          const r = p.new as any;
          if (r?.user_id && r?.last_read_at) setReadMap((prev) => ({ ...prev, [r.user_id]: r.last_read_at }));
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "study_group_messages", filter: `group_id=eq.${groupId}` },
        (p) => {
          const old = p.old as Msg;
          if (old?.id) setMessages((prev) => prev.filter((x) => x.id !== old.id));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, load, appendMessage]);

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
      const seenByOthers = members.filter((mm) => mm.user_id !== userId && readMap[mm.user_id] && new Date(readMap[mm.user_id]) >= new Date(m.created_at)).length;
      const isLastMine = mine && !messages.slice(i + 1).some((x) => x.user_id === userId);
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
          receipt={mine ? (seenByOthers > 0 ? "seen" : "sent") : undefined}
          seenCount={mine ? seenByOthers : undefined}
          seenText={isLastMine && seenByOthers > 0 ? `Seen by ${seenByOthers}` : undefined}
        />,
      );
    });
    return out;
  }, [messages, userId]);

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
    // Server moderation gate: 18+ text/pictures block here and record a
    // strike (week -> month -> permanent chat ban). Text stays in the box
    // for editing; an explicit picture is cleared and its upload deleted.
    try {
      const verdict: any = await checkMsg({
        data: { source: "group", text: body || undefined, imageUrl: imageUrl ?? undefined },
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
    const baseRow = { group_id: groupId, user_id: user.id, sender_name: senderName, body } as any;
    const row = imageUrl ? { ...baseRow, image_url: imageUrl } as any : baseRow;
    let { data, error } = await (supabase as any)
      .from("study_group_messages")
      .insert(row)
      .select("*")
      .single();
    if (error && isImageColumnError(error.message)) {
      imageColumnRef.current = false;
      warnPhotoFallbackOnce();
      const r2 = await (supabase as any)
        .from("study_group_messages")
        .insert({ group_id: groupId, user_id: user.id, sender_name: senderName, body: body || "[Photo]" })
        .select("*")
        .single();
      if (!r2.error) {
        data = r2.data;
        error = null;
      } else {
        error = r2.error;
      }
    }
    setSending(false);
    if (error) return toast.error(error.message);
    if (data) appendMessage(data as Msg);
    setText("");
    clearPendingImage();
    scrollBottom();
    // Member notifications: DB trigger notify_group_message.
    // Clear group notification badge for sender (new + legacy hrefs).
    try {
      await (supabase as any).from("notifications").update({ read_at: new Date().toISOString() })
        .eq("user_id", userId).in("href", [`/campus/chat/group-${groupId}`, `/campus#chat-group-${groupId}`]).is("read_at", null);
    } catch {}
    try {
      const nowIso = new Date().toISOString();
      await (supabase as any).from("study_group_reads").upsert({ group_id: groupId, user_id: userId, last_read_at: nowIso }, { onConflict: "group_id,user_id" });
      setReadMap((prev) => ({ ...prev, [userId]: nowIso }));
    } catch {}
  }

  return (
    <>
    {profileUserId && <ProfileSheet userId={profileUserId} onClose={() => setProfileUserId(null)} />}
    <div className={`flex h-full w-full min-w-0 max-w-full flex-col overflow-hidden overflow-x-hidden rounded-[24px] border border-border bg-card ${fullScreen ? "min-h-0" : "min-h-[min(520px,60dvh)]"}`}>
      <div className="flex items-center">
        {/* No inner back arrow here: the full-screen thread page already
            shows the labelled "Campus" pill above this panel (21/12,
            Debola: "remove one back button"). One way back, clearly
            labelled, is enough. */}
        <div className="min-w-0 flex-1">
          <ChatHeader name={groupNameLocal || groupName || "Study group"} avatarUrl={groupPictureUrl} subtitle={typeof memberCount === "number" ? `${memberCount} member${memberCount === 1 ? "" : "s"}` : undefined} />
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
      <div className="flex items-center justify-between px-3 py-1.5">
        <span className="text-[11px] text-muted-foreground">{typeof memberCount === "number" ? `${memberCount} member${memberCount === 1 ? "" : "s"}` : ""}</span>
        <button type="button" onClick={() => setSettingsOpen((v) => !v)} className="rounded-full border border-border px-3 py-1 text-[11px] font-semibold hover:bg-accent">
          Group settings
        </button>
      </div>
      {settingsOpen && (
        <GroupSettingsPanel
          groupId={groupId}
          userId={userId}
          groupName={groupNameLocal}
          ownerId={groupOwnerId}
          onNameChange={setGroupNameLocal}
          onLeave={() => toast.success("Left group — open Campus to re-join from the Groups tab")}
          onPictureChange={setGroupPictureUrl}
        />
      )}
      <StudyRoomPanel groupId={groupId} userId={userId} senderName={senderName} groupName={groupNameLocal || groupName} onPosted={appendMessage} />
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
