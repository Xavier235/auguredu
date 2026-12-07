import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="relative mt-32 overflow-hidden border-t border-white/[0.06] bg-[#050510]/60 backdrop-blur">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_80%_at_50%_0%,rgba(34,211,238,0.12),transparent_70%)]" />
      <div className="relative mx-auto max-w-7xl px-6 py-10 text-sm text-white/50">
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-3">
            <span className="font-display text-xs font-bold uppercase tracking-[0.28em] text-white/80">Augur<span className="text-gradient">.edu</span></span>
            <span className="h-3 w-px bg-white/15" />
            <p className="text-white/50">© {new Date().getFullYear()} Predictions for learners.</p>
          </div>
          <nav className="flex flex-wrap gap-x-5 gap-y-2 text-white/60">
            <Link to="/about" className="hover:text-cyan-200">About</Link>
            <Link to="/help" className="hover:text-cyan-200">Help &amp; contact</Link>
            <Link to="/privacy" className="hover:text-cyan-200">Privacy</Link>
            <Link to="/terms" className="hover:text-cyan-200">Terms</Link>
            <Link to="/insights" className="hover:text-cyan-200">My insights</Link>
          </nav>
          <p className="text-[11px] uppercase tracking-[0.22em] text-white/35">Statistical guidance · Not a guarantee</p>
        </div>
      </div>
    </footer>
  );
}
