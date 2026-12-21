import { describe, expect, it } from "vitest";
import {
  CHAT_NOTIFICATION_PREVIEW_MAX,
  buildDirectChatNotification,
  buildGroupChatNotification,
  chatMessagePreview,
  notificationBodyText,
} from "./chat-notifications";

// Chat notification context (21 Dec 2026): a chat card must never be
// blank. New notifications carry sender + where + a real preview;
// legacy blank rows fall back to honest derived words from the
// title — never an invented snippet.

describe("chatMessagePreview", () => {
  it("uses the actual message text, trimmed", () => {
    expect(chatMessagePreview("  hello there  ")).toBe("hello there");
    expect(chatMessagePreview("line one\nline two")).toBe("line one line two");
  });

  it("trims long messages to the preview limit with an ellipsis", () => {
    const long = "a".repeat(300);
    const preview = chatMessagePreview(long);
    expect(preview.length).toBeLessThanOrEqual(CHAT_NOTIFICATION_PREVIEW_MAX);
    expect(preview.endsWith("…")).toBe(true);
    expect(long.startsWith(preview.slice(0, 20))).toBe(true);
  });

  it("labels photo-only messages instead of going blank", () => {
    expect(chatMessagePreview("", { hasImage: true })).toBe("Sent a photo");
    expect(chatMessagePreview(null, { hasImage: true })).toBe("Sent a photo");
    expect(chatMessagePreview("   ", { hasImage: true, imageName: "notes.jpg" })).toBe(
      "Sent a photo: notes.jpg",
    );
  });

  it("prefers real text when a photo has a caption", () => {
    expect(chatMessagePreview("see this page", { hasImage: true, imageName: "x.jpg" })).toBe(
      "see this page",
    );
  });

  it("never returns empty, even with nothing to show", () => {
    expect(chatMessagePreview("")).toBe("New message");
    expect(chatMessagePreview(null)).toBe("New message");
    expect(chatMessagePreview(undefined, {})).toBe("New message");
  });
});

describe("buildDirectChatNotification", () => {
  it("names the sender in the title and previews the text", () => {
    expect(buildDirectChatNotification({ senderName: "Debola", body: "Oii" })).toEqual({
      title: "New message from Debola",
      body: "Oii",
    });
  });

  it("keeps context for photo-only DMs", () => {
    expect(buildDirectChatNotification({ senderName: "Debola", body: "", hasImage: true }).body).toBe(
      "Sent a photo",
    );
  });
});

describe("buildGroupChatNotification", () => {
  it("names the group in the title and sender + preview in the body", () => {
    expect(
      buildGroupChatNotification({ senderName: "Ada", groupName: "Physics crew", body: "meet at 4" }),
    ).toEqual({
      title: "New message in Physics crew",
      body: "Ada: meet at 4",
    });
  });

  it("falls back honestly without a group name, and labels photos", () => {
    const n = buildGroupChatNotification({ senderName: "Ada", body: "", hasImage: true });
    expect(n.title).toBe("New group message");
    expect(n.body).toBe("Ada: Sent a photo");
  });
});

describe("notificationBodyText (display fallback)", () => {
  it("shows the stored body when there is one", () => {
    expect(notificationBodyText({ kind: "chat", title: "New message from Ada", body: "  hi  " })).toBe("hi");
    expect(notificationBodyText({ kind: "payment", title: "Premium activated", body: "Confirmed." })).toBe(
      "Confirmed.",
    );
  });

  it("derives context for legacy blank DM rows from the title", () => {
    expect(notificationBodyText({ kind: "chat", title: "New message from Ada", body: null })).toBe(
      "Ada sent you a message — tap to open",
    );
    expect(notificationBodyText({ kind: "chat", title: "New message from Ada", body: "   " })).toBe(
      "Ada sent you a message — tap to open",
    );
  });

  it("derives context for legacy blank group rows from the title", () => {
    expect(notificationBodyText({ kind: "chat", title: "New message in Physics crew", body: "" })).toBe(
      "New message in Physics crew — tap to open",
    );
    expect(notificationBodyText({ kind: "chat", title: "New group message", body: null })).toBe(
      "New group message — tap to open",
    );
  });

  it("uses a safe generic line when the title gives nothing away", () => {
    // Debola's 21 Dec screenshot: title "Debola", body blank.
    expect(notificationBodyText({ kind: "chat", title: "Debola", body: null })).toBe(
      "New chat message — tap to open",
    );
    expect(notificationBodyText({ kind: "chat", title: "", body: "" })).toBe(
      "New chat message — tap to open",
    );
  });

  it("never invents a snippet — fallback words contain no quoted message text", () => {
    const text = notificationBodyText({ kind: "chat", title: "Debola", body: null });
    expect(text).not.toContain("Debola sent");
    expect(text).toContain("tap to open");
  });

  it("leaves non-chat blank rows blank (title carries them, as before)", () => {
    expect(notificationBodyText({ kind: "payment", title: "Premium activated", body: null })).toBe("");
    expect(notificationBodyText({ kind: "xp", title: "+10 XP", body: "" })).toBe("");
  });

  it("a chat card can never render an empty body through this helper", () => {
    const cases = [
      { kind: "chat", title: "New message from Ada", body: null },
      { kind: "chat", title: "New message in Crew", body: "" },
      { kind: "chat", title: "Debola", body: "   " },
      { kind: "chat", title: "", body: null },
      { kind: "chat", title: null, body: null },
    ];
    for (const c of cases) expect(notificationBodyText(c).trim().length).toBeGreaterThan(0);
  });
});
