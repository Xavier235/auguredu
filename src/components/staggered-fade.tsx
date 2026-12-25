// Staggered fade-in for Augur AI answers (website-effects reference 73).
// The answer's words fade in one after another (.augur-stagger-word in
// styles.css, transform + opacity only). The text stays real, selectable
// text — copy, speech and screen readers all still see the full answer —
// and prefers-reduced-motion (plus the site's pop-reduced mirror) stils it.
export function staggeredDelayMs(wordIndex: number): number {
  return Math.min(wordIndex * 22, 650);
}

export function StaggeredFadeText({ text }: { text: string }) {
  let word = 0;
  const tokens = text.split(/(\s+)/);
  return (
    <>
      {tokens.map((tok, i) => {
        if (!tok) return null;
        if (/^\s+$/.test(tok)) return <span key={i}>{tok}</span>;
        const delay = staggeredDelayMs(word);
        word += 1;
        return (
          <span key={i} className="augur-stagger-word" style={{ animationDelay: `${delay}ms` }}>
            {tok}
          </span>
        );
      })}
    </>
  );
}
