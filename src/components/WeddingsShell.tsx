import { Link, useRouterState } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { ArrowLeft, Heart, LayoutDashboard, Mail, Menu, Receipt, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const weddingNav = [
  { to: "/weddings", label: "Overview", icon: LayoutDashboard },
  { to: "/weddings/enquiries", label: "Enquiries", icon: Mail },
  { to: "/weddings/projects", label: "Weddings", icon: Heart },
  { to: "/weddings/invoices", label: "Invoices", icon: Receipt },
] as const;

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const path = useRouterState({ select: (s: any) => s.location.pathname as string });
  const isOn = (to: string) => path === to || (to !== "/weddings" && path.startsWith(`${to}/`)) || (to === "/weddings" && (path === "/weddings" || path === "/weddings/"));
  return (
    <nav className="flex flex-col gap-1">
      {weddingNav.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          onClick={onNavigate}
          className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
            isOn(to) ? "bg-[#D8B98A]/15 text-[#D8B98A]" : "text-[#F1EDE4]/70 hover:bg-white/[0.06] hover:text-[#F1EDE4]"
          }`}
        >
          <Icon className="h-[18px] w-[18px] shrink-0" />
          <span className="truncate">{label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function WeddingsShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#1C3B40] text-[#F1EDE4]">
      <header className="sticky top-0 z-30 border-b border-[#3B5C61] bg-[#1C3B40]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-baseline gap-3">
            <Link to="/weddings" className="font-serif text-lg tracking-tight text-[#F1EDE4] sm:text-xl">
              Nine3 <span className="italic text-[#D8B98A]">Weddings</span>
            </Link>
            <span className="hidden text-[10px] font-semibold uppercase tracking-[0.28em] text-[#F1EDE4]/50 sm:inline">Studio</span>
          </div>
          <div className="hidden items-center gap-1 md:flex">
            {weddingNav.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className="rounded-full px-4 py-2 text-sm font-medium text-[#F1EDE4]/70 transition-colors hover:text-[#F1EDE4]"
                activeProps={{ className: "bg-[#D8B98A]/15 text-[#D8B98A]" }}
                activeOptions={{ exact: to === "/weddings" }}
              >
                {label}
              </Link>
            ))}
            <a
              href="https://studio.nine3designs.co.uk/dashboard"
              className="ml-3 inline-flex items-center gap-2 rounded-full border border-[#3B5C61] px-4 py-2 text-sm font-medium text-[#F1EDE4]/80 transition-colors hover:border-[#D8B98A]/50 hover:text-[#F1EDE4]"
            >
              <ArrowLeft className="h-4 w-4" /> Nine3 Studio
            </a>
          </div>
          <button
            type="button"
            aria-label="Menu"
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded-full border border-[#3B5C61] p-2 text-[#F1EDE4] md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {menuOpen && (
          <div className="border-t border-[#3B5C61] px-4 pb-4 pt-2 md:hidden">
            <NavLinks onNavigate={() => setMenuOpen(false)} />
            <a href="https://studio.nine3designs.co.uk/dashboard" className="mt-3 inline-flex items-center gap-2 px-3.5 py-2 text-sm text-[#F1EDE4]/70">
              <ArrowLeft className="h-4 w-4" /> Back to Nine3 Studio
            </a>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6 sm:pt-8">{children}</main>

      <footer className="border-t border-[#3B5C61] px-4 py-6 text-center text-xs text-[#F1EDE4]/50">
        Nine3 Weddings · separate books, separate projects ·{" "}
        <button type="button" className="underline underline-offset-4 hover:text-[#D8B98A]" onClick={() => supabase.auth.signOut().then(() => (window.location.href = "/auth"))}>
          sign out
        </button>
      </footer>
    </div>
  );
}
