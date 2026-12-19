import type { ReactNode } from "react";

/**
 * Shared inner-page heading — plain section label, display headline, short
 * lede. Centered by default (marketing pages); left-aligned via align="left"
 * for tool pages, which get a slightly smaller title so the tool itself,
 * not the heading, is the first thing that matters.
 */
export function PageHero({
  eyebrow,
  title,
  lede,
  align = "center",
}: {
  eyebrow: string;
  title: ReactNode;
  lede?: ReactNode;
  align?: "center" | "left";
}) {
  const center = align === "center";
  return (
    <header className={`mb-10 max-w-3xl ${center ? "mx-auto text-center" : "text-left"}`}>
      <p className={`text-xs font-bold uppercase tracking-[0.18em] text-primary ${center ? "text-center" : "text-left"}`}>
        {eyebrow}
      </p>
      <h1 className={`space-title mt-3 font-normal leading-[1.05] text-4xl ${center ? "md:text-6xl" : "md:text-5xl"}`}>{title}</h1>
      {lede ? <p className={`mt-4 text-base leading-relaxed text-muted-foreground md:text-lg ${center ? "mx-auto max-w-2xl" : "max-w-2xl"}`}>{lede}</p> : null}
    </header>
  );
}
