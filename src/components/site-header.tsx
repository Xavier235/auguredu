import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { Sparkles, LogOut, Search, Menu, X, ShieldCheck, Crown, ChevronDown, Hexagon } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { tierLabel } from "@/lib/payments-config";
import { NotificationCenter } from "@/components/notification-center";
import { useTheme } from "@/hooks/use-theme";
import { Sun, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { alphabeticalBy } from "@/lib/list-order";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function SiteHeader() {
  const { location } = useRouterState();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [verified, setVerified] = useState(false);
  const [tier, setTier] = useState<string>("free");

  useEffect(() => {
    if (!user) { setVerified(false); setTier("free"); return; }
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("is_verified_student, subscription_tier")
        .eq("id", user.id)
        .maybeSingle();
      setVerified(!!(data as any)?.is_verified_student);
      setTier((data as any)?.subscription_tier ?? "free");
    })();
  }, [user?.id]);

  const navSections = [
    {
      label: "Study",
      links: alphabeticalBy(
        [
          { to: "/exam", label: "Exams" },
          { to: "/library", label: "Library" },
          { to: "/study-plan", label: "Study Plan" },
          { to: "/timetable", label: "Timetable" },
          { to: "/quiz", label: "Quiz" },
          { to: "/courses", label: "Course notes" },
        ],
        (link) => link.label,
      ),
    },
    {
      label: "Tools",
      links: alphabeticalBy(
        [
          { to: "/cgpa", label: "CGPA" },
          { to: "/predictor", label: "JAMB Predictor" },
          { to: "/projects", label: "Projects" },
          ...(user ? [{ to: "/weakness", label: "Weak spots" }] : []),
        ],
        (link) => link.label,
      ),
    },
    {
      label: "Community",
      links: alphabeticalBy(
        [
          { to: "/campus", label: "Campus" },
          { to: "/chat", label: "Chat" },
        ],
        (link) => link.label,
      ),
    },
    ...(user
      ? [
          {
            label: "Account",
            links: alphabeticalBy(
              [
                { to: "/profile", label: "My profile" },
                { to: "/insights", label: "My insights" },
                { to: "/settings", label: "Settings" },
                { to: "/pricing", label: "Pricing" },
                ...(tier === "free" ? [{ to: "/upgrade", label: "Upgrade" }] : []),
              ],
              (link) => link.label,
            ),
          },
        ]
      : []),
    {
      label: "Help",
      links: [{ to: "/how-it-works", label: "How it works & FAQ" }],
    },
  ];

  const isActive = (path: string) =>
    location.pathname === path || (path !== "/" && location.pathname.startsWith(`${path}/`));

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) return;
    setOpen(false);
    navigate({ to: "/search", search: { q: query } });
  }

  return (
    <header className="header-glow-line sticky top-0 z-50 w-full border-b border-white/[0.06] bg-[#050510]/70 backdrop-blur-xl saturate-150">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5">
        <Link to="/" className="group relative flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-cyan-300/30 bg-gradient-to-br from-cyan-400/20 via-violet-500/20 to-fuchsia-500/20 shadow-[0_0_28px_-4px_rgba(34,211,238,0.7)] ring-1 ring-white/10">
            <Sparkles className="h-5 w-5 text-cyan-200 drop-shadow-[0_0_8px_rgba(34,211,238,0.9)]" />
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-cyan-300 ring-pulse" />
          </div>
          <span className="flex flex-col leading-none">
            <span className="font-display text-[17px] font-bold tracking-[0.14em] text-white">AUGUR<span className="text-gradient">.EDU</span></span>
            <span className="mt-1 hidden text-[8px] font-semibold uppercase tracking-[0.32em] text-cyan-200/70 sm:block">Predict · Elevate</span>
          </span>
        </Link>

        {/* Compact desktop navigation, grouped by destination */}
        <nav aria-label="Main navigation" className="hidden items-center gap-1 xl:flex">
          {navSections.map((section) => (
            <DropdownMenu key={section.label}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={`nav-link-glow gap-1 rounded-full px-3 ${section.links.some((link) => isActive(link.to)) ? "bg-cyan-400/10 text-cyan-100" : "text-white/70 hover:text-white"}`}
                >
                  {section.label}
                  <ChevronDown className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-48">
                <DropdownMenuLabel>{section.label}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {section.links.map((link) => (
                  <DropdownMenuItem key={link.to} asChild>
                    <Link
                      to={link.to}
                      aria-current={isActive(link.to) ? "page" : undefined}
                      className={isActive(link.to) ? "font-semibold text-primary" : ""}
                    >
                      {link.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ))}
        </nav>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={toggle}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="h-9 w-9 shrink-0 rounded-full border-white/10 bg-white/[0.04] backdrop-blur hover:border-cyan-300/30 hover:text-cyan-200"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>

        {/* Desktop search */}
        <form
          onSubmit={submitSearch}
          className="hidden items-center gap-2 rounded-full border border-border bg-background/50 px-3 py-1.5 2xl:flex"
        >
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search…"
            className="w-36 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </form>

        {/* Desktop auth */}
        <div className="ml-auto hidden md:block">
          {user ? (
            <div className="flex items-center gap-2">
              <NotificationCenter />
              {verified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                  <ShieldCheck className="h-3 w-3" /> Verified student
                </span>
              )}
              {tier !== "free" && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300">
                  <Crown className="h-3 w-3" /> {tierLabel(tier)}
                </span>
              )}
              <span className="hidden text-sm text-muted-foreground xl:inline">
                {user.email}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await signOut();
                  navigate({ to: "/" });
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="btn-futur btn-shine rounded-full px-5 py-2 text-sm font-semibold text-white"
            >
              Sign in
            </Link>
          )}
        </div>

        {/* Mobile menu toggle */}
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => setOpen((v) => !v)}
          className="h-9 w-9 shrink-0 rounded-full border-white/10 bg-white/[0.04] backdrop-blur xl:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="xl:hidden">
          <div className="glass-strong mx-4 mb-4 max-h-[75vh] overflow-y-auto rounded-3xl p-4">
            <form
              onSubmit={submitSearch}
              className="mb-3 flex items-center gap-2 rounded-full border border-border bg-background/60 px-3 py-2"
            >
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search Augur…"
                className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </form>

            <nav aria-label="Main navigation" className="space-y-4">
              {navSections.map((section) => (
                <section key={section.label}>
                  <h2 className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {section.label}
                  </h2>
                  <div className="grid grid-cols-2 gap-1">
                    {section.links.map((link) => (
                      <Link
                        key={link.to}
                        to={link.to}
                        onClick={() => setOpen(false)}
                        aria-current={isActive(link.to) ? "page" : undefined}
                        className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          isActive(link.to)
                            ? "bg-primary text-primary-foreground"
                            : "text-foreground hover:bg-muted"
                        }`}
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                </section>
              ))}
            </nav>

            <div className="mt-3 border-t border-border pt-3">
              {user ? (
                <div className="space-y-2">
                  <div className="px-2 text-xs text-muted-foreground truncate">
                    {user.email}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={async () => {
                      setOpen(false);
                      await signOut();
                      navigate({ to: "/" });
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </Button>
                </div>
              ) : (
                <Link
                  to="/auth"
                  onClick={() => setOpen(false)}
                  className="block rounded-full bg-primary px-5 py-2 text-center text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
