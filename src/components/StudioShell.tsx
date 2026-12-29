import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard, Users, FolderKanban, CheckSquare, Receipt, Wallet, CalendarCheck, FileSignature, Tags, ClipboardList, LayoutTemplate, Heart, LogOut, Menu, Search, Bell, X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useRows } from "@/lib/db";
import { LOGO_WORDMARK_LIGHT_URL } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CommandPalette } from "@/components/CommandPalette";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

// Studio inbox bell · client-side portal actions (uploads, team sheets, requests).
function StudioBell() {
  const rows = useRows("activity_log", { select: "*, clients(name)" }).data ?? [];
  const key = "nine3-studio-bell-seen";
  const [seen, setSeen] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { setSeen(Number(localStorage.getItem(key) || 0)); }, []);
  if (seen === null) return null;

  const items = (rows as Any[]).filter((a) => a.actor === "client");
  const fresh = items.filter((a) => new Date(a.created_at).getTime() > seen);
  const markRead = () => { localStorage.setItem(key, String(Date.now())); setSeen(Date.now()); };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label="Notifications"
        className="flex w-full items-center gap-3 rounded-sm border border-sidebar-accent px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:text-sidebar-foreground"
      >
        <Bell className="h-4 w-4" /> Notifications
        {fresh.length > 0 && (
          <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E8B25C] px-1.5 text-[10px] font-bold text-[#272B2B]">
            {fresh.length > 9 ? "9+" : fresh.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 max-h-[65vh] w-[min(22rem,calc(100vw-3rem))] overflow-y-auto rounded-2xl border border-white/12 bg-[#12292c] p-4 text-[#F5F1E8] shadow-[0_40px_90px_-20px_rgba(0,0,0,.7)]">
          <div className="flex items-center justify-between gap-2">
            <p className="font-heading text-base font-bold">Client activity</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1 text-[#F5F1E8]/60 hover:bg-white/10 hover:text-[#F5F1E8]" aria-label="Close"><X className="h-4 w-4" /></button>
          </div>
          {items.length === 0 ? (
            <p className="mt-3 text-sm text-[#F5F1E8]/60">Nothing yet · client uploads and requests appear here.</p>
          ) : (
            <>
              <ul className="mt-3 space-y-2">
                {(fresh.length ? fresh : items).slice(0, 12).map((a: Any) => (
                  <li key={a.id} className={`rounded-xl border px-3 py-2 text-sm ${new Date(a.created_at).getTime() > seen ? "border-[#7AD3A5]/40 bg-[#7AD3A5]/10" : "border-white/10 bg-white/[0.04]"}`}>
                    <p className="font-medium text-[#F5F1E8]">{a.clients?.name ?? "Client"}</p>
                    <p className="mt-0.5 text-[#F5F1E8]/75">{a.message}</p>
                    <p className="mt-0.5 text-[11px] text-[#F5F1E8]/45">{new Date(a.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                  </li>
                ))}
              </ul>
              {fresh.length > 0 && (
                <button type="button" onClick={markRead} className="mt-3 w-full rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#F5F1E8]/80 transition hover:bg-white/10">Mark all read</button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}


export const nav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/clients", label: "Clients", icon: Users },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/invoices", label: "Invoices", icon: Receipt },
  { to: "/payments", label: "Monthly payments", icon: CalendarCheck },
  { to: "/expenses", label: "Expenses", icon: Wallet },
  { to: "/proposals", label: "Proposals & Contracts", icon: FileSignature },
  { to: "/pricing", label: "Pricing", icon: Tags },
  { to: "/onboarding", label: "Onboarding", icon: ClipboardList },
  { to: "/templates", label: "Templates", icon: LayoutTemplate },
] as const;

function SignOutButton() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <button
      onClick={signOut}
      className="flex w-full items-center gap-3 rounded-sm border border-sidebar-accent px-3 py-2 text-left text-sm text-sidebar-foreground/80 transition-colors hover:text-sidebar-foreground"
    >
      <LogOut className="h-4 w-4 shrink-0" /> Sign out
    </button>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <nav className="flex flex-col gap-1">
        {nav.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            onClick={onNavigate}
            className="group flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
            activeProps={{ className: "nav-active" }}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            <span className="truncate">{label}</span>
          </Link>
        ))}
      </nav>
      <Link
        to="/weddings"
        onClick={onNavigate}
        className="mt-3 flex items-center gap-3.5 rounded-xl border border-sidebar-accent px-3.5 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
      >
        <Heart className="h-[18px] w-[18px] shrink-0" />
        <span className="truncate">Weddings portal</span>
      </Link>
    </>
  );
}

export function StudioShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  // Phone tab bar: the five things Natalie reaches for most, plus everything else.
  const tabs = [
    { to: "/dashboard", label: "Home", icon: LayoutDashboard },
    { to: "/clients", label: "Clients", icon: Users },
    { to: "/projects", label: "Projects", icon: FolderKanban },
    { to: "/tasks", label: "Tasks", icon: CheckSquare },
    { to: "/invoices", label: "Invoices", icon: Receipt },
  ] as const;
  const isOn = (to: string) => path === to || path.startsWith(`${to}/`);
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Mobile top bar */}
      <div className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/10 bg-sidebar px-4 py-3 text-sidebar-foreground shadow-[0_10px_24px_-18px_rgba(0,0,0,.9)] md:hidden">
        <img src={LOGO_WORDMARK_LIGHT_URL} alt="Nine3 Designs" className="h-11 w-auto max-w-[50vw] object-contain" />
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setPaletteOpen(true)} className="h-10 w-10 border-sidebar-accent bg-transparent text-sidebar-foreground hover:bg-sidebar-accent">
            <Search className="h-[18px] w-[18px]" />
          </Button>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" className="h-10 w-10 border-sidebar-accent bg-transparent text-sidebar-foreground hover:bg-sidebar-accent">
              <Menu className="h-[18px] w-[18px]" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="h-full bg-sidebar text-sidebar-foreground">
            <SheetHeader>
              <SheetTitle className="text-left text-sidebar-foreground">
                <img src={LOGO_WORDMARK_LIGHT_URL} alt="Nine3 Designs" className="h-8" />
              </SheetTitle>
            </SheetHeader>
            <div className="mt-2 px-2"><NavLinks onNavigate={() => setMenuOpen(false)} /></div>
            <div className="mt-4 space-y-1.5 px-3"><StudioBell /><SignOutButton /></div>
          </SheetContent>
        </Sheet>
        </div>
      </div>
      {/* Desktop sidebar */}
      <aside className="no-print hidden bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:overflow-y-auto md:overscroll-contain">
        <div className="px-6 pb-1 pt-6">
          <img src={LOGO_WORDMARK_LIGHT_URL} alt="Nine3 Designs" className="h-11 w-auto max-w-full object-contain" />
          <p className="mt-3 font-script text-xs font-semibold uppercase tracking-[0.3em] text-sidebar-primary">Studio</p>
        </div>
        <button onClick={() => setPaletteOpen(true)} className="mx-3 mb-3 mt-4 flex w-[calc(100%-1.5rem)] items-center gap-3 rounded-sm border border-sidebar-accent px-3 py-2 text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent">
          <Search className="h-4 w-4" /> Search
          <kbd className="ml-auto rounded border border-sidebar-accent px-1.5 text-[10px]">⌘K</kbd>
        </button>
        <div className="px-3 pb-4"><NavLinks /></div>
        <div className="mt-auto space-y-1.5 px-3 pb-6 pt-4"><StudioBell /><SignOutButton /></div>
      </aside>
      <main className="studio-main min-w-0 flex-1 overflow-x-hidden px-4 pb-28 pt-4 md:px-10 md:py-8">
        {children}
        <footer className="mt-10 border-t pt-6 text-center text-xs text-muted-foreground md:mt-16">
          Nine3 Studio · crafted by <a href="https://nine3designs.co.uk" target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">Nine3 Designs</a> · Your Vision. Our Design.
        </footer>
      </main>
      {/* Mobile tab bar */}
      <nav
        className="no-print fixed inset-x-0 bottom-0 z-40 flex border-t border-white/10 bg-sidebar/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {tabs.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold transition-colors ${isOn(to) ? "text-[#F5F1E8]" : "text-sidebar-foreground/55"}`}
          >
            <Icon className="h-[21px] w-[21px]" />
            <span>{label}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setMenuOpen(true)} className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold text-sidebar-foreground/55">
          <Menu className="h-[21px] w-[21px]" />
          <span>More</span>
        </button>
      </nav>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}

