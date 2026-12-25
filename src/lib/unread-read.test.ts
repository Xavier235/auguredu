import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const directChat = readFileSync(new URL("../components/direct-chat.tsx", import.meta.url), "utf8");
const groupChat = readFileSync(new URL("../components/group-chat.tsx", import.meta.url), "utf8");
const campus = readFileSync(new URL("../routes/campus.tsx", import.meta.url), "utf8");
const notificationCenter = readFileSync(new URL("../components/notification-center.tsx", import.meta.url), "utf8");

// 25 Dec 2026, Debola: opened messages still counted as unread.
// Root causes locked here: a DM/group message arriving while its
// chat was open was appended but never marked read; DM load cleared
// direct_messages.read_at but not its bell notifications; campus
// group unread matched notifications by exact title equality while
// new rows are titled "New message in <group>"; and opening the
// bell panel never cleared the items it showed.

describe("opened messages are no longer counted unread", () => {
  it("DM load clears both the messages and their bell notifications", () => {
    expect(directChat).toContain('`/campus/chat/dm-${peerId}`');
    // load() marks the DM rows first, then the notification rows
    const loadIdx = directChat.indexOf('from("direct_messages").update({ read_at');
    const notifIdx = directChat.indexOf('from("notifications").update', loadIdx);
    expect(loadIdx).toBeGreaterThan(-1);
    expect(notifIdx).toBeLessThan(loadIdx + 1200);
  });

  it("a DM arriving in the open chat is marked read right away", () => {
    expect(directChat).toContain('eq("id", m.id).is("read_at", null)');
    expect(directChat).toContain("document.hidden");
  });

  it("a group message arriving in the open group clears bell + read receipt", () => {
    expect(groupChat).toContain("incoming.user_id !== userId");
    expect(groupChat).toContain("study_group_reads");
  });

  it("returning to a visible tab marks hidden arrivals read", () => {
    expect(directChat).toContain("visibilitychange");
    expect(groupChat).toContain("visibilitychange");
  });

  it("campus counts group unread by href group id, not title equality", () => {
    expect(campus).toContain('select("title, href, read_at")');
    expect(campus).toContain("group-([a-f0-9-]+)");
    expect(campus).not.toContain("g.name === n.title");
  });

  it("opening the bell panel clears what it shows", () => {
    expect(notificationCenter).toContain("if (!open || loading || unread === 0) return;");
    expect(notificationCenter).toContain("void markAllRead();");
  });
});
