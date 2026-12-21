import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { LogOut, Search, Menu, X, ShieldCheck, Crown, ChevronDown, Sun, Moon, BookOpen, HelpCircle, FileText, Users, MessageCircle, Sparkles, LayoutGrid, Timer, Camera, GraduationCap, Store, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { tierLabel } from "@/lib/payments-config";
import { NotificationCenter } from "@/components/notification-center";
import { useTheme } from "@/hooks/use-theme";
import { Button } from "@/components/ui/button";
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const [showAll, setShowAll] = useState(false);
  const [verified, setVerified] = useState(false);
  const [tier, setTier] = useState<string>("free");

  useEffect(() => { setOpen(false); setShowAll(false); }, [location.pathname]);
  // Expanded "All tools" links sit at the panel bottom; scroll them into
  // view so a tap lands on the link, not on the backdrop below the panel.
  useEffect(() => {
    if (!open || !showAll) return;
    const el = panelRef.current;
    if (!el) return;
    requestAnimationFrame(() =>
      el.scrollTo({
        top: el.scrollHeight,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      }),
    );
  }, [open, showAll]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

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

  const isOwner = user?.email?.toLowerCase().trim() === "ayindeadebola9@gmail.com";

  const studyLinks = [
    { to: "/courses", label: "Course notes" },
    { to: "/quiz", label: "Quiz" },
    { to: "/quests", label: "Quests" },
    { to: "/exam", label: "Exams" },
    { to: "/study-plan", label: "Study Plan" },
    { to: "/timetable", label: "Timetable" },
  ];
  const toolsLinks = [
    { to: "/premium-tools", label: "Premium Toolbox" },
    { to: "/cbt", label: "CBT Simulator" },
    { to: "/snap", label: "Snap-to-solve" },
    { to: "/scholarships", label: "Scholarships" },
    { to: "/notes-market", label: "Notes Market" },
    { to: "/predictor", label: "Predictor" },
    { to: "/cgpa", label: "CGPA" },
    { to: "/projects", label: "Projects" },
    ...(user ? [{ to: "/weakness", label: "Weak spots" }] : []),
  ];
  const accountLinks = [
    { to: "/profile", label: "Profile" },
    { to: "/insights", label: "Insights" },
    { to: "/settings", label: "Settings" },
    { to: "/pricing", label: "Pricing" },
    { to: "/how-it-works", label: "Help" },
    ...(isOwner ? [{ to: "/admin", label: "Admin" }] : []),
  ];
  const quickTiles = [
    { to: "/courses", label: "Course notes", icon: BookOpen },
    { to: "/quiz", label: "Quiz", icon: HelpCircle },
    { to: "/quests", label: "Quests", icon: Trophy },
    { to: "/exam", label: "Exams", icon: FileText },
    { to: "/campus", label: "Campus", icon: Users },
    { to: "/chat", label: "Chat", icon: MessageCircle },
    { to: "/cbt", label: "CBT Sim", icon: Timer },
    { to: "/snap", label: "Snap-to-solve", icon: Camera },
    { to: "/scholarships", label: "Scholarships", icon: GraduationCap },
    { to: "/notes-market", label: "Notes Market", icon: Store },
    { to: "/premium-tools", label: "Premium Toolbox", icon: Sparkles },
  ];
  // Menu-only tools. Account items (Profile, Insights, Settings, Pricing, Help,
  // Admin) live ONLY in the avatar/account bubble — no duplicates here.
  // Deduped: items already in quickTiles are not repeated here.
  const allLinks = [
    { to: "/study-plan", label: "Study Plan" },
    { to: "/timetable", label: "Timetable" },
    { to: "/predictor", label: "Predictor" },
    { to: "/cgpa", label: "CGPA" },
    { to: "/projects", label: "Projects" },
    ...(user ? [{ to: "/weakness", label: "Weak spots" }] : []),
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

  const initial = user?.email?.trim().charAt(0).toUpperCase() || "A";

  return (
    <>
    <header className="header-glow-line sticky top-0 z-[100] w-full border-b border-border bg-background/80 backdrop-blur-md saturate-150">
      <style>{`@keyframes menuIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}} @keyframes drawerIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}} .menu-tile{animation:menuIn .35s ease both} .menu-drawer{animation:drawerIn .25s ease both} .nav-pop{transition:transform .15s ease} .nav-pop:hover{transform:translateY(-1px)} .nav-pop:active{transform:scale(.96)} @media (prefers-reduced-motion: reduce){.menu-tile,.menu-drawer{animation:none !important}.nav-pop{transition:none}.nav-pop:hover,.nav-pop:active{transform:none}}`}</style>
      <div className="mx-auto flex max-w-7xl items-center gap-1.5 px-3 py-3 sm:gap-2 sm:px-6">
        <Link to="/" className="group relative flex shrink-0 items-center gap-2.5 nav-pop">
          <img src="/icon-512.png" alt="Augur.edu" className="pop-logo h-10 w-10 rounded-2xl object-cover shadow-[0_0_28px_-4px_rgba(139,92,246,0.6)]" />
          <span className="logo-brand hidden text-[18.4px] min-[420px]:block">Augur<i>edu</i></span>
        </Link>

        {/* Desktop: only Study, Tools, Campus, Chat */}
        <nav aria-label="Main navigation" className="ml-2 hidden items-center gap-1 xl:flex">
          {[
            { label: "Study", links: studyLinks },
            { label: "Tools", links: toolsLinks },
          ].map((section) => (
            <DropdownMenu key={section.label}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-augur-active={section.links.some((l) => isActive(l.to)) ? "true" : undefined}
                  className={`nav-pop augur-tab-shadow min-h-[44px] gap-1 rounded-full px-3 ${section.links.some((l) => isActive(l.to)) ? "bg-primary/10 text-primary shadow-[inset_0_-3px_0_var(--color-accent)]" : "text-foreground/70 hover:text-foreground"}`}
                >
                  {section.label}
                  <ChevronDown className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="z-[120] min-w-44">
                <DropdownMenuLabel>{section.label}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {section.links.map((link, i) => (
                  <DropdownMenuItem key={link.to} asChild style={{ animation: `menuIn .3s ease ${i * 40}ms both` }}>
                    <Link to={link.to} aria-current={isActive(link.to) ? "page" : undefined} className={isActive(link.to) ? "font-semibold text-primary" : ""}>
                      {link.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ))}
          {[
            { to: "/campus", label: "Campus" },
            { to: "/chat", label: "Chat" },
          ].map((link) => (
            <Link
              key={link.to}
              to={link.to}
              aria-current={isActive(link.to) ? "page" : undefined}
              className={`nav-pop augur-tab-shadow inline-flex min-h-[44px] items-center rounded-full px-3 text-sm font-medium ${isActive(link.to) ? "bg-primary/10 text-primary shadow-[inset_0_-3px_0_var(--color-accent)]" : "text-foreground/70 hover:text-foreground"}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {/* Search icon → expands */}
          <form onSubmit={submitSearch} className="hidden items-center xl:flex">
            <div className={`flex items-center gap-2 rounded-full border border-border transition-all duration-300 ${searchOpen ? "w-44 border-primary/40 bg-background px-3 py-2" : "w-11 justify-center border-transparent"}`}>
              <button type={searchOpen ? "submit" : "button"} onClick={() => { if (!searchOpen) { setSearchOpen(true); } }} aria-label="Search" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-accent">
                <Search className="h-4 w-4 text-muted-foreground" />
              </button>
              {searchOpen && (
                <input aria-label="Search Augur"
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onBlur={() => { if (!q.trim()) setSearchOpen(false); }}
                  placeholder="Search…"
                  className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
              )}
            </div>
          </form>

          <Button type="button" variant="outline" size="icon" onClick={toggle} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} className="h-11 w-11 shrink-0 rounded-full">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          {user ? (
            <>
              <NotificationCenter />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label="Your account" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent font-semibold text-primary-foreground text-sm nav-pop augur-tab-shadow">
                    {initial}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="z-[120] min-w-52">
                  <DropdownMenuLabel>
                    <span className="block max-w-44 truncate">{user.email}</span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {verified && <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-600 dark:text-emerald-300"><ShieldCheck className="h-3 w-3" /> Verified</span>}
                      {tier !== "free" && <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-600 dark:text-amber-300"><Crown className="h-3 w-3" /> {tierLabel(tier)}</span>}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {accountLinks.map((link, i) => (
                    <DropdownMenuItem key={link.to} asChild style={{ animation: `menuIn .3s ease ${i * 40}ms both` }}>
                      <Link to={link.to} aria-current={isActive(link.to) ? "page" : undefined} className={isActive(link.to) ? "font-semibold text-primary" : ""}>{link.label}</Link>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={async () => { await signOut(); navigate({ to: "/" }); }}>
                    <LogOut className="mr-2 h-3.5 w-3.5" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Link to="/auth" className="pill-glossy pill-glossy-sm whitespace-nowrap px-4 py-2 text-sm font-semibold">Sign in</Link>
          )}

          <button type="button" data-testid="hamburger-menu" onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }} style={{ touchAction: "manipulation" }} className="augur-tab-shadow inline-flex h-11 min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-foreground xl:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-nav">
            {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            <span className="hidden text-xs font-semibold min-[380px]:inline">{open ? "Close" : "Menu"}</span>
          </button>
        </div>
      </div>

    </header>

      {/* Mobile drawer — fixed below header so it can never be clipped by the header's backdrop-blur */}
      {open && (
        <div id="mobile-nav" className="fixed inset-x-0 top-[65px] z-[99] xl:hidden">
          <div aria-hidden="true" onClick={() => setOpen(false)} className="fixed inset-0 top-[65px] bg-black/40" />
          <div ref={panelRef} role="dialog" aria-label="Menu" data-lenis-prevent="" className="menu-drawer relative mx-4 mt-2 max-h-[calc(100dvh-85px)] overflow-y-auto rounded-3xl border border-border bg-popover p-4 text-popover-foreground shadow-2xl">
            <form onSubmit={submitSearch} className="mb-3 flex items-center gap-2 rounded-full border border-border bg-background/60 px-3 py-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input aria-label="Search Augur" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Augur…" className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            </form>

            <nav aria-label="Main navigation" className="grid min-w-0 grid-cols-2 gap-2">
              {quickTiles.map((tile, i) => {
                const Icon = tile.icon;
                return (
                  <Link
                    key={tile.to}
                    to={tile.to}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(tile.to) ? "page" : undefined}
                    style={{ animationDelay: `${i * 50}ms` }}
                    className={`menu-tile augur-tab-shadow flex min-h-[64px] items-center gap-3 rounded-2xl border px-3 py-2 text-sm font-semibold transition-all hover:-translate-y-0.5 active:scale-95 ${isActive(tile.to) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/60 hover:border-primary/40"}`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="min-w-0 break-words">{tile.label}</span>
                  </Link>
                );
              })}
            </nav>

            <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="mt-3 flex min-h-[44px] w-full items-center justify-between rounded-2xl border border-border bg-background/60 px-4 text-sm font-semibold nav-pop augur-tab-shadow">
              <span className="inline-flex items-center gap-2"><LayoutGrid className="h-4 w-4" /> All tools</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${showAll ? "rotate-180" : ""}`} />
            </button>
            {showAll && (
              <nav aria-label="All tools" className="menu-tile mt-2 grid min-w-0 grid-cols-2 gap-1">
                {allLinks.map((link) => (
                  <Link key={link.to} to={link.to} onClick={() => setOpen(false)} aria-current={isActive(link.to) ? "page" : undefined} className={`augur-tab-shadow inline-flex min-h-[44px] items-center rounded-xl px-3 py-2 text-sm font-medium ${isActive(link.to) ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                    {link.label}
                  </Link>
                ))}
              </nav>
            )}

          </div>
        </div>
      )}
    </>
  );
}
