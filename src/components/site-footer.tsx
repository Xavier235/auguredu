import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="pop-footer relative mt-32 overflow-hidden border-t border-border bg-background/60 backdrop-blur">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_80%_at_50%_0%,rgba(34,211,238,0.12),transparent_70%)]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-10 text-sm text-white/70">
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-3">
            <span className="logo-brand text-[15px]">
              Augur<i>edu</i>
            </span>
            <span className="h-3 w-px bg-white/15" />
            <p className="text-white/70">© {new Date().getFullYear()} Predictions for learners.</p>
          </div>
          <nav className="flex flex-wrap gap-x-5 gap-y-2 text-white/70">
            <Link to="/about" className="hover:text-cyan-200">
              About
            </Link>
            <Link to="/help" className="hover:text-cyan-200">
              Help &amp; contact
            </Link>
            <Link to="/privacy" className="hover:text-cyan-200">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-cyan-200">
              Terms
            </Link>
            <Link to="/refund-policy" className="hover:text-cyan-200">
              Refund policy
            </Link>
            <Link to="/cookie-policy" className="hover:text-cyan-200">
              Cookie policy
            </Link>
            <Link to="/insights" className="hover:text-cyan-200">
              My insights
            </Link>
          </nav>
          <p className="text-[11px] uppercase tracking-[0.22em] text-white/70">
            Statistical guidance · Not a guarantee
          </p>
          <a href="mailto:ayindeadebola9@gmail.com" className="hover:text-cyan-200">
            Support: ayindeadebola9@gmail.com
          </a>
        </div>
      </div>
    </footer>
  );
}
