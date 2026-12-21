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
