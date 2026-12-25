import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnswerMark } from "./micro-interactions";

// Item F (21 Dec): the correct-answer animation fires ONLY where the real
// marking logic says correct. Wrong answers keep the plain X (the routes
// still add the existing row shake), and the pop is stilled under
// prefers-reduced-motion in styles.css.
describe("AnswerMark (correct-answer animation, item F)", () => {
  it("animates a drawn tick when the answer is correct", () => {
    const html = renderToString(<AnswerMark correct className="h-5 w-5" />);
    expect(html).toContain("augur-correct-pop");
    expect(html).toContain("augur-check-circle");
    expect(html).toContain("augur-check-path");
    expect(html).toContain("Correct answer");
  });

  it("shows a plain X with no animation when the answer is wrong", () => {
    const html = renderToString(<AnswerMark correct={false} className="h-5 w-5" />);
    expect(html).not.toContain("augur-correct-pop");
    expect(html).not.toContain("augur-check-circle");
    expect(html).toContain("Wrong answer");
  });

  it("keeps the caller's size and colours on both branches", () => {
    const ok = renderToString(
      <AnswerMark correct className="mt-0.5 h-4 w-4" correctClassName="text-emerald-400" />,
    );
    expect(ok).toContain("h-4");
    expect(ok).toContain("text-emerald-400");
    const bad = renderToString(
      <AnswerMark correct={false} className="mt-0.5 h-4 w-4" wrongClassName="text-destructive" />,
    );
    expect(bad).toContain("text-destructive");
  });

  it("stills the pop under prefers-reduced-motion", () => {
    const css = readFileSync(join(process.cwd(), "src/styles.css"), "utf8");
    const stillLine = css
      .split("\n")
      .find((line) => line.includes("animation: none") && line.includes("augur-shake"));
    expect(stillLine).toBeTruthy();
    expect(stillLine).toContain(".augur-correct-pop");
    expect(css).toContain("@keyframes augur-correct-pop");
  });
});

describe("chat Copy pill (25 Dec 2026, Debola)", () => {
  it("uses one shared small dark pill for user and Augur AI messages", () => {
    const chat = readFileSync(join(process.cwd(), "src/routes/chat.tsx"), "utf8");
    // The old big pale user-bubble pill is gone...
    expect(chat).not.toContain("bg-white/10 text-white/80");
    // ...and both sides render the one shared class (same size,
    // padding, dark translucent background, border, icon and text).
    expect(chat).toContain("const CHAT_COPY_PILL_CLASS =");
    expect(chat).toContain("border border-border/60 bg-background/50 px-2.5 py-1.5 text-[11px]");
    expect(chat).toContain(": CHAT_COPY_PILL_CLASS");
    // Copy behaviour and accessible label are unchanged.
    expect(chat).toContain('aria-label={copied ? "Copied" : "Copy message"}');
    expect(chat).toContain("const ok = await copyText(clean);");
  });

  it("gives sent messages Copy + Edit only, in the same small pill, with a save/cancel editor", () => {
    const chat = readFileSync(join(process.cwd(), "src/routes/chat.tsx"), "utf8");
    // Edit appears only for the sender's own saved messages, beside Copy,
    // using the exact same shared pill class as Augur AI's action row.
    expect(chat).toContain("{canEdit && (");
    expect(chat).toContain('aria-label="Edit your message"');
    expect(chat).toContain("<Pencil");
    expect(chat).toContain("const canEdit = mine && !!onEdit && !m.id.startsWith(\"tmp-\");");
    // Minimal editor: labelled textarea, Save and Cancel, keyboard exit.
    expect(chat).toContain('aria-label="Edit your message"');
    expect(chat).toContain('aria-label="Save edited message"');
    expect(chat).toContain('aria-label="Cancel editing"');
    expect(chat).toContain("await onEdit(m.id, next);");
    // Assistant-only actions stay gated to Augur AI replies.
    expect(chat).toContain("{!mine && m.content.trim().length > 0 && <SpeakButton text={clean} />}");
    expect(chat).toContain("{!mine && onRegenerate && (");
  });

  it("edit server function only updates the signed-in student's own user row after safety checks", () => {
    const fns = readFileSync(join(process.cwd(), "src/lib/chat.functions.ts"), "utf8");
    expect(fns).toContain("export const editChatMessage = createServerFn");
    expect(fns).toContain('.eq("user_id", userId)');
    expect(fns).toContain('.eq("role", "user")');
    expect(fns).toContain('await assertChatAllowed({');
    expect(fns).toContain('source: hasProfessorPrefix ? "professor" : "augur_ai"');
    expect(fns).toContain('.update({ content: stored })');
  });

  it("renders visibly small on phones: opts out of the global 44px minimum, tap area stays via hit-44", () => {
    const chat = readFileSync(join(process.cwd(), "src/routes/chat.tsx"), "utf8");
    const css = readFileSync(join(process.cwd(), "src/styles.css"), "utf8");
    const voice = readFileSync(join(process.cwd(), "src/components/voice.tsx"), "utf8");
    // Every chat action pill (Copy both states, Regenerate, Listen)
    // carries the visible-small opt-out plus the invisible tap area.
    expect(chat).toContain("augur-chat-pill hit-44 inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/50");
    expect(chat).toContain("augur-chat-pill hit-44 inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30");
    expect(chat).toContain("augur-chat-pill hit-44 inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-muted");
    expect(voice).toContain("augur-chat-pill hit-44 inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/50 px-2.5 py-1.5");
    // Listen no longer forces its own visible 44px height.
    expect(voice).not.toContain("min-h-[44px] items-center gap-1.5");
    // The opt-out rule itself: more specific than the plain-button
    // coarse-pointer minimums, so the visible pill stays ~28px tall.
    expect(css).toContain("button.augur-chat-pill");
    expect(css).toContain("min-height: 0;");
    expect(css).toContain(".hit-44::after");
  });
});
