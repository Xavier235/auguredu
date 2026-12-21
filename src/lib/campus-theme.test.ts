import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Campus auto-adapts to the site theme (21 Dec, Debola: "auto adapt
// theme for campus it looks out of place"): both campus routes must
// draw every surface/text/accent/border colour from the shared theme
// tokens (bg-background, bg-card, bg-primary, ...) so campus follows
// the site's light/dark switching exactly like every other tab,
// instead of the old forced-dark WhatsApp palette.
const campus = readFileSync(new URL("../routes/campus.tsx", import.meta.url), "utf8");
const chatThread = readFileSync(
  new URL("../routes/campus.chat.$thread.tsx", import.meta.url),
  "utf8",
);
const chatUi = readFileSync(new URL("../components/chat-ui.tsx", import.meta.url), "utf8");
const directChat = readFileSync(new URL("../components/direct-chat.tsx", import.meta.url), "utf8");
const groupChat = readFileSync(new URL("../components/group-chat.tsx", import.meta.url), "utf8");
const notificationCenter = readFileSync(new URL("../components/notification-center.tsx", import.meta.url), "utf8");
// 21 Dec follow-up: the cf85f14 pass only scanned the two route files,
// so the signed-in chat interior (chat-ui/direct-chat/group-chat)
// stayed forced-dark on a light page — Debola's screenshot showed a
// near-black panel with dark-on-dark labels. The signed-in surfaces
// are scanned now too, so this cannot slip again.
const signedInChat = chatUi + "\n" + directChat + "\n" + groupChat;
const routesBoth = campus + "\n" + chatThread;
const both = routesBoth + "\n" + signedInChat;
const bothLower = both.toLowerCase();

const OLD_WHATSAPP_HEXES = [
  "#0b141a",
  "#202c33",
  "#111b21",
  "#2a3942",
  "#00a884",
  "#06cf9c",
  "#005c4b",
  "#06251f",
  "#8696a0",
  "#25d366",
];

describe("campus follows the shared site theme", () => {
  it("has no forced-dark zone and no old WhatsApp-palette hexes", () => {
    expect(both).not.toContain("augur-dark-zone");
    for (const hex of OLD_WHATSAPP_HEXES) {
      expect(bothLower).not.toContain(hex);
    }
    expect(both.match(/#[0-9a-fA-F]{6}/g)).toBeNull();
  });

  it("uses token colours, not white-on-dark utilities or amber one-offs", () => {
    // Route shells only: the shared chat pieces legitimately use
    // text-white on coloured avatar photos/initials and on the
    // photo lightbox overlay, in both themes.
    expect(routesBoth).not.toContain("text-white");
    expect(routesBoth).not.toContain("border-white");
    expect(routesBoth).not.toContain("bg-white");
    expect(routesBoth).not.toContain("amber-400");
    expect(both).not.toContain("amber-400");
  });

  it("campus page is built from shared tokens in both modes", () => {
    for (const token of [
      "bg-background",
      "text-foreground",
      "bg-card",
      "bg-muted",
      "border-border",
      "text-muted-foreground",
      "bg-primary",
      "text-primary-foreground",
      "text-primary",
      "bg-accent",
    ]) {
      expect(campus).toContain(token);
    }
  });

  it("campus chat thread shell is built from shared tokens too", () => {
    for (const token of [
      "bg-background",
      "text-foreground",
      "bg-card",
      "border-border",
      "bg-primary",
      "text-primary-foreground",
    ]) {
      expect(chatThread).toContain(token);
    }
  });

  it("signed-in chat surfaces carry no forced-dark palette either", () => {
    expect(signedInChat).not.toContain("augur-dark-zone");
    for (const hex of OLD_WHATSAPP_HEXES) {
      expect(signedInChat.toLowerCase()).not.toContain(hex);
    }
    for (const forced of ["bg-[#111B21]", "bg-[#0B141A]", "bg-[#202C33]", "bg-[#2E3338]"]) {
      expect(signedInChat).not.toContain(forced);
    }
    // Panels, composer and bubbles draw from shared tokens in both modes.
    expect(directChat).toContain("border-border bg-card");
    expect(groupChat).toContain("border-border bg-card");
    for (const token of ["bg-card", "bg-muted", "bg-primary", "text-foreground", "placeholder:text-muted-foreground"]) {
      expect(chatUi).toContain(token);
    }
  });

  it("presence is derived from the heartbeat, never printed for everyone", () => {
    // chat-ui labels come from isUserActive(presenceLastSeenAt); group
    // headers pass no presence and render no presence line at all.
    expect(chatUi).toContain("presenceLastSeenAt");
    expect(chatUi).toContain("isUserActive");
    expect(chatUi).toContain("Not active now");
    expect(groupChat).not.toContain("presenceLastSeenAt");
    expect(directChat).toContain("peerLastSeenAt");
    expect(campus).toContain("last_seen_at");
    expect(campus).not.toContain("people online for a study session");
  });

  it("has one People entry only: the bottom tab, not the top pill", () => {
    // 21 Dec, Debola: "remove the top people icon leave the one at
    // the button". The top pill only filtered the chat list to DMs;
    // the bottom People tab is the people directory and stays.
    expect(campus).not.toContain('{ id: "dms", label: "People" }');
    expect(campus).not.toContain('chatFilter === "dms"');
    expect(campus).toContain('{ id: "people", label: "People", icon: Users }');
    expect(campus).toContain("People on campus");
  });

  it("chat view has exactly one back button: the labelled Campus pill", () => {
    // 21 Dec, Debola: "remove one back button". The full-screen thread
    // page shows the labelled Campus pill above the panel; DirectChat
    // and GroupChat each rendered a second small arrow inside the
    // panel header pointing at the same place. The inner arrows are
    // gone; the outer pill is the one way back.
    expect(chatThread.match(/aria-label="Back to Campus"/g)).toHaveLength(1);
    expect(chatThread).toContain('to="/campus"');
    expect(directChat).not.toContain("Back to Campus");
    expect(groupChat).not.toContain("Back to Campus");
    expect(directChat).not.toContain("ArrowLeft");
    expect(groupChat).not.toContain("ArrowLeft");
  });

  it("chat notifications always render context, never a blank body", () => {
    // 21 Dec, Debola: "let the chat notification have context not just
    // blanks". The panel renders through notificationBodyText, which
    // returns the stored preview or honest derived words for legacy
    // blank chat rows — a chat card can never come out empty.
    expect(notificationCenter).toContain("notificationBodyText");
    expect(notificationCenter).toContain("const bodyText = notificationBodyText(n);");
    expect(notificationCenter).toContain("{bodyText &&");
    expect(notificationCenter).not.toContain("{n.body &&");
  });

  it("chat notifications are trigger-created, not dead client inserts", () => {
    // Sender-side inserts into notifications for peers are blocked by
    // RLS (auth.uid() = user_id) and failed silently in catch{}; the
    // DB triggers (migration 20261221160000) create DM/group rows
    // with sender/group title, real preview and deep-link hrefs.
    expect(directChat).not.toContain('from("notifications").insert');
    expect(groupChat).not.toContain('from("notifications").insert');
  });

  it("avatar initials keep distinct hues without the old palette", () => {
    expect(campus).toContain("avatarColor");
    expect(campus).toContain("oklch(0.62 0.15 285)");
    expect(bothLower).not.toContain("#00a884");
    expect(bothLower).not.toContain("#25d366");
  });
});
