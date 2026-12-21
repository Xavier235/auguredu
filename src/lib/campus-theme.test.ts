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
const both = campus + "\n" + chatThread;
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
    expect(both).not.toContain("text-white");
    expect(both).not.toContain("border-white");
    expect(both).not.toContain("bg-white");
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

  it("avatar initials keep distinct hues without the old palette", () => {
    expect(campus).toContain("avatarColor");
    expect(campus).toContain("oklch(0.62 0.15 285)");
    expect(bothLower).not.toContain("#00a884");
    expect(bothLower).not.toContain("#25d366");
  });
});
