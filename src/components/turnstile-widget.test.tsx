import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TurnstileWidget } from "./turnstile-widget";

// SSR render only: effects (script load, widget render) never run here,
// which is exactly the disabled-mode surface plus the enabled shell.
// Network behaviour is mocked away by never mounting in a DOM.
describe("TurnstileWidget", () => {
  it("renders nothing when disabled (no site key)", () => {
    const html = renderToString(
      <TurnstileWidget siteKey="" onTokenChange={() => {}} />,
    );
    expect(html).toBe("");
  });

  it("renders a labelled security-check group when a site key is present", () => {
    const html = renderToString(
      <TurnstileWidget siteKey="test-site-key" onTokenChange={() => {}} />,
    );
    expect(html).toContain("Security check");
    expect(html).toContain('aria-label="Security check"');
    // The public site key is a prop, never a secret in the shell, and
    // no script is injected during server rendering.
    expect(html).not.toContain("challenges.cloudflare.com");
  });

  it("trims a whitespace-only key back to disabled", () => {
    const html = renderToString(
      <TurnstileWidget siteKey="   " onTokenChange={() => {}} />,
    );
    expect(html).toBe("");
  });
});
