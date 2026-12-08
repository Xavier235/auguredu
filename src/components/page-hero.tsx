import type { ReactNode } from "react";

/**
 * Shared inner-page hero — the SpaceEdu pattern reduced to a component:
 * small-caps eyebrow, display headline, short brand rule, lede.
 * Centered by default (marketing pages); left-aligned via align="left".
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
      <p className={`space-eyebrow ${center ? "text-center" : "text-left"} text-primary`}>
        {eyebrow}
      </p>
      <h1 className="space-title mt-4 text-4xl font-normal leading-[1.05] md:text-6xl">{title}</h1>
      <span className={`space-rule mt-6 ${center ? "space-rule-center" : ""}`} aria-hidden="true" />
      {lede ? <p className={`mt-6 text-base leading-relaxed text-muted-foreground md:text-lg ${center ? "mx-auto max-w-2xl" : "max-w-2xl"}`}>{lede}</p> : null}
    </header>
  );
}
