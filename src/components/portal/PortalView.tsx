import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CalendarDays, Check, ChevronDown, Bell, ClipboardList, Download, FileText, FolderKanban, Heart, HelpCircle, Image as ImageIcon, Menu, PartyPopper, Receipt, Upload, X, Home, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Empty, StatusBadge } from "@/components/common";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { applyFills, Blocks, parseBlocks } from "@/components/DocumentSheet";
import { downloadElementAsPdf, openElementAsPdf } from "@/lib/pdf";
import { ProposalDocument } from "@/components/ProposalDocument";
import { supabase } from "@/integrations/supabase/client";
import { getPortal, portalAction } from "@/lib/portal.functions";
import { PMPortal } from "@/components/portal/PMPortal";
import { effectiveStatus, fmtDate, invoiceTotals, LOGO_MARK_WHITE_URL, LOGO_WORDMARK_LIGHT_URL, money, type LineItem } from "@/lib/format";
import { FX_SLOTS, normalizeGraphics } from "@/lib/graphics";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export function PortalView({ token }: { token: string | null }) {
  const fetchPortal = useServerFn(getPortal);
  // Lighter polling: the portal is a glance-and-go page, so a minute between refreshes keeps it
  // current without re-downloading everything (and re-signing files) every 30 seconds on mobile.
  const q = useQuery({ queryKey: ["portal", token], queryFn: () => fetchPortal({ data: { token } }), retry: false, refetchInterval: 60000, staleTime: 20000, refetchOnWindowFocus: true });
  if (q.isLoading) return <PortalLoader />;
  if (q.error) return <PortalError error={q.error} />;
  const p = q.data!;
  // The brand questionnaire opens in its own window (/portal/<link>?questionnaire=1) so the
  // client gets a clean full-page form instead of an overlay inside the portal shell.
  const questionnaireOnly =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("questionnaire") === "1";
  if (questionnaireOnly) {
    return (
      <QuestionnairePage
        p={p}
        token={token}
        onClose={() => {
          if (window.opener) window.close();
          else window.location.href = window.location.pathname;
        }}
      />
    );
  }
  return (
    <Shell name={p.client.company || p.client.name} tone={p.client.portal_type === "sports" ? "sports" : p.client.portal_type === "pm" ? "pm" : undefined}>
      {p.client.portal_type === "sports" ? <SportsPortal p={p} token={token} /> : p.client.portal_type === "pm" ? <PMPortal p={p} token={token} /> : <StandardPortal p={p} token={token} />}
    </Shell>
  );
}

// A tab left open across a deploy calls server functions that no longer exist, which shows up
// as "data is undefined". Reload once to pick up the new build, and never show raw error text.
function PortalError({ error }: { error: unknown }) {
  const msg = String((error as Error)?.message ?? error ?? "");
  const stale = /data is undefined|dynamically imported|ChunkLoadError|Failed to fetch|NetworkError/i.test(msg);
  useEffect(() => {
    if (!stale) return;
    const KEY = "nine3-portal-reload";
    if (sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, "1");
    const t = setTimeout(() => window.location.reload(), 900);
    return () => clearTimeout(t);
  }, [stale]);
  return (
    <Shell>
      <Empty>
        <span className="block font-medium text-foreground">
          {stale ? "Refreshing your portal to pick up the latest version" : "We could not load your portal just now"}
        </span>
        <span className="mt-2 block text-sm">
          {stale ? "This takes a second. If nothing happens, tap the button below." : "Check your connection and try again."}
        </span>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
        >
          Reload portal
        </button>
      </Empty>
    </Shell>
  );
}

function MobileTabs({ tabs, value, onChange }: { tabs: { v: string; l: string }[]; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = tabs.find((t) => t.v === value);
  return (
    <div className="mb-6 md:hidden">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between rounded-md border bg-card px-4 py-3 text-sm font-medium">
        <span className="flex items-center gap-2"><Menu className="h-4 w-4" />{current ? current.l : "Menu"}</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-1 rounded-md border bg-card p-2">
          {tabs.map((t) => (
            <button key={t.v} type="button" onClick={() => { onChange(t.v); setOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }} className={`block w-full rounded px-3 py-2 text-left text-sm hover:bg-accent ${t.v === value ? "portal-tab-active font-semibold" : ""}`}>
              {t.l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Shell({ children, name, tone }: { children: ReactNode; name?: string; tone?: "sports" | "pm" }) {
  const saraHost = typeof window !== "undefined" && /(^|\.)advancedassessmentandsolutions\.co\.uk$/i.test(window.location.hostname);
  const saraBadge = saraHost ? "/branding/sara-logo.png" : null;
  // No tone = the standard Nine3 client portal: dark studio shell, menu on the left.
  const studio = !tone;
  return (
    <div className={`min-h-screen bg-background${studio ? " portal-studio" : ""}${tone === "sports" ? " sports" : ""}${tone === "pm" ? " pm" : ""}`}>
      <style>{`
        .portal-fade { animation: portalFade .45s ease both; }
        @keyframes portalFade { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        [role="progressbar"] > * { transition: transform .9s cubic-bezier(.2,.8,.2,1); }
        .pop-in { animation: popIn .5s ease both; }
        @keyframes popIn { 0% { opacity: 0; transform: scale(.92); } 60% { transform: scale(1.02); } 100% { opacity: 1; transform: scale(1); } }
        .confetti-piece { position: fixed; top: -6vh; width: 8px; height: 14px; border-radius: 2px; z-index: 60; animation: confettiFall linear forwards; }
        @keyframes confettiFall { 0% { transform: translateY(-4vh) rotate(0deg); opacity: 1; } 100% { transform: translateY(108vh) rotate(720deg); opacity: 0; } }
        .portal-logo-load { animation: logoPulse 1.6s ease-in-out infinite; }
        .portal-tab-active { background: #FFD520 !important; color: #0A2140 !important; }
        .hero-away::after { content: none !important; }
        .hero-away { --hero-glow: none; }
        @keyframes logoPulse { 0%,100% { opacity: .8; transform: scale(1); } 50% { opacity: 1; transform: scale(1.05); } }
      /* ---- sports premium theme (glass / dark) ---- */
        .sports { background: linear-gradient(180deg, #0A2140 0%, #081B33 45%, #050F1F 100%) !important; color: #EAF2FF; }
        .sports::before { content: ""; position: fixed; inset: 0; pointer-events: none; background:
          radial-gradient(620px 420px at 12% -2%, rgba(30,111,224,.28), transparent 62%),
          radial-gradient(520px 360px at 88% 6%, rgba(255,213,32,.09), transparent 60%),
          radial-gradient(760px 520px at 50% 108%, rgba(30,111,224,.14), transparent 62%); z-index: 0; }
        .sports main, .sports footer, .sports header { position: relative; z-index: 1; }
        .sports header { background: transparent !important; }
        .sports header img { filter: drop-shadow(0 6px 24px rgba(0,0,0,.45)); }
        .sports header p { color: rgba(234,242,255,.6); }
        .sports footer { color: rgba(234,242,255,.4); }
        .sports footer a { color: rgba(234,242,255,.7); }
        .sports .bg-card { background: rgba(255,255,255,.055) !important; border-color: rgba(255,255,255,.12) !important; backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); box-shadow: 0 10px 34px rgba(0,0,0,.28); }
        .sports .rounded-md, .sports .rounded-lg { border-radius: 1.1rem; }
        .sports h1, .sports h2, .sports h3 { color: #fff; }
        .sports .text-primary-deep, .sports .text-foreground { color: #EAF2FF !important; }
        .sports .text-muted-foreground { color: rgba(234,242,255,.55) !important; }
        .sports .eyebrow { color: #FFD520 !important; }
        .sports .border-dashed { border-color: rgba(255,255,255,.25) !important; }
        .sports-hero { position: relative; overflow: hidden; background: var(--hero-bg, linear-gradient(135deg, rgba(30,111,224,.5), rgba(10,53,110,.55))) !important; border: 1px solid rgba(255,255,255,.14) !important; border-radius: 1.5rem !important; backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); box-shadow: 0 24px 64px rgba(0,0,0,.4); }
        .sports-hero::after { content: ""; position: absolute; right: -70px; top: -70px; width: 280px; height: 280px; background: radial-gradient(circle, rgba(255,213,32,.28), transparent 70%); border-radius: 50%; pointer-events: none; }
        .sports [role="progressbar"] { background: rgba(255,255,255,.14) !important; border-radius: 999px; }
        .sports [role="progressbar"] > * { background: #FFD520 !important; }
        .sports [role="tablist"] { gap: 4px; background: rgba(255,255,255,.06) !important; border: 1px solid rgba(255,255,255,.12) !important; border-radius: 999px !important; padding: 6px !important; backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); box-shadow: 0 10px 34px rgba(0,0,0,.28); }
        .sports [role="tab"] { border-radius: 999px !important; color: rgba(234,242,255,.6) !important; font-weight: 600; transition: color .2s, background .2s; }
        .sports [role="tab"]:hover { color: #fff !important; }
        .sports [role="tab"][data-state="active"] { background: #fff !important; color: #0A2547 !important; box-shadow: 0 6px 18px rgba(0,0,0,.35); }
        .sports li.rounded-md { transition: transform .25s ease, background .25s ease, border-color .25s ease; }
        .sports li.rounded-md:hover { background: rgba(255,255,255,.09) !important; transform: translateY(-2px); border-color: rgba(255,255,255,.22) !important; }
        .sports .bg-muted { background: rgba(255,255,255,.08) !important; }
        .sports .text-success { color: #6EE7A0 !important; }
        .sports .bg-success\/15 { background: rgba(110,231,160,.12) !important; }
        .sports .text-destructive { color: #FF8A8A !important; }
        .sports .bg-destructive\/10 { background: rgba(255,138,138,.12) !important; }
        .sports input[type="checkbox"] { accent-color: #FFD520; }        .sports .bg-cream { background: rgba(255,255,255,.06) !important; border-color: rgba(255,255,255,.12) !important; }
        .sports .bg-primary { background: #fff !important; color: #0A2547 !important; }
        .sports .bg-primary:hover { background: rgba(255,255,255,.85) !important; }
        .sports .bg-background { background: rgba(255,255,255,.06) !important; color: #EAF2FF !important; }
        .sports .text-primary { color: #9CC2FF !important; }
        .sports details summary { color: #EAF2FF; }
        .sports .accent-primary { accent-color: #FFD520; }
        .sports ::selection { background: rgba(255,213,32,.35); }
        .sports [role="progressbar"] { background: rgba(255,255,255,.14) !important; border-radius: 999px; }
        .sports [role="progressbar"] > * { background: #FFD520 !important; }
        .sports .fx-card { background: rgba(255,255,255,.05) !important; border-color: rgba(255,255,255,.1) !important; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: 0 10px 30px rgba(0,0,0,.25); }
        .sports .fx-card:hover { background: rgba(255,255,255,.085) !important; transform: translateY(-2px); border-color: rgba(255,255,255,.2) !important; box-shadow: 0 16px 40px rgba(0,0,0,.35); }
        .sports .fx-card:hover { background: rgba(255,255,255,.085) !important; transform: translateY(-2px); border-color: rgba(255,255,255,.2) !important; box-shadow: 0 16px 40px rgba(0,0,0,.35); }
        .sports [role="tab"] { border-radius: 999px !important; transition: background .2s ease, transform .2s ease, box-shadow .2s ease; }
        .sports [role="tab"]:hover { background: rgba(255,255,255,.1); transform: translateY(-1px); }
        .sports .upload-glass { background: rgba(255,255,255,.04) !important; border-color: rgba(255,255,255,.2) !important; }
        .sports .file-btn { background: linear-gradient(135deg, #FFD520, #E8BE0D); color: #0A2547 !important; }
        .sports .fx-modal textarea, .sports .fx-modal input { background: rgba(255,255,255,.08) !important; border-color: rgba(255,255,255,.15) !important; color: #EAF2FF !important; }
        .sports .fx-modal ::placeholder { color: rgba(255,255,255,.35); }
        .sports .fx-modal { animation: fxpop .28s cubic-bezier(.2,.9,.3,1.15); }
        @keyframes fxpop { from { opacity: 0; transform: translateY(18px) scale(.97); } to { opacity: 1; transform: none; } }
        .sports [role="tablist"] { gap: 4px !important; border-radius: 999px !important; padding: 5px !important; background: rgba(255,255,255,.08) !important; border: 1px solid rgba(255,255,255,.14) !important; }
        .sports [role="tab"] { color: rgba(234,242,255,.72) !important; font-weight: 600; letter-spacing: .09em; }
        .sports [role="tab"][aria-selected="true"] { background: linear-gradient(135deg, #FFD520, #E8BE0D) !important; color: #0A2547 !important; box-shadow: 0 6px 18px rgba(255,213,32,.3); }
        .hero-bg-lines { position: absolute; inset: 0; pointer-events: none; background-image: repeating-linear-gradient(115deg, rgba(255,255,255,.07) 0 1px, transparent 1px 30px), radial-gradient(circle at 88% 15%, rgba(255,213,32,.22), transparent 50%), radial-gradient(circle at 5% 100%, rgba(126,200,227,.15), transparent 45%); }
        .hero-underline { height: 4px; width: 130px; border-radius: 999px; background: linear-gradient(90deg, #FFD520, rgba(255,255,255,.9)); animation: heroshine 2.8s ease-in-out infinite; }
        @keyframes heroshine { 0%,100% { width: 130px; opacity: .95; } 50% { width: 230px; opacity: .55; } }
        @media (max-width: 640px) {
          .sports main { padding-left: 1rem !important; padding-right: 1rem !important; }
          .sports-hero { padding: 1.1rem !important; }
          .sports-hero h2 { font-size: 1.4rem !important; }
          .sports header img { height: 4.25rem !important; }
          .sports .fx-card { padding: .875rem !important; gap: .75rem !important; }
          .sports .fx-date { height: 2.9rem !important; width: 2.9rem !important; }
          .sports section.rounded-md { padding: 1rem !important; }
          .sports section.rounded-md h2 { font-size: 1.05rem !important; }
        }

      `}</style>
      {studio ? (
        children
      ) : (
      <>
      <header className="relative overflow-hidden bg-primary-deep text-primary-foreground" style={{ background: tone === "pm" ? "linear-gradient(135deg,#0d1c34 0%,#1e3050 55%,#2f3844 130%)" : "linear-gradient(135deg,#174B50 0%,#35636A 45%,#B7C2C4 130%)" }}>
        <div className="hero-bg-lines" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-2.5 px-6 pb-7 pt-9 text-center md:pt-11">
          {saraBadge ? <img src={saraBadge} alt="Advanced Assessment & Solutions" className="h-12 w-auto max-w-[300px] md:h-14" style={{ filter: "drop-shadow(0 10px 26px rgba(0,0,0,.45))" }} /> : <img src={LOGO_WORDMARK_LIGHT_URL} alt="Nine3 Designs" className="h-16 w-auto md:h-20" style={{ filter: "drop-shadow(0 10px 26px rgba(0,0,0,.45))" }} />}
          <div className="h-px w-28 rounded-full bg-gradient-to-r from-transparent via-white/45 to-transparent" />
          <p className="text-[10px] font-semibold uppercase tracking-[0.4em] text-white/60">Client Portal</p>
        </div>
        {name && <div className="relative mx-auto max-w-5xl px-6 pb-8 text-center"><p className="text-sm opacity-70">Welcome back,</p><h1 className="font-heading text-4xl font-bold tracking-tight md:text-5xl" style={tone === "sports" ? { fontFamily: "'League Spartan', sans-serif", color: "#FFD520" } : tone === "pm" ? { fontFamily: "'Playfair Display', serif", color: "#fff" } : undefined}>{name}</h1></div>}
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">{children}</main>
      <footer className="pb-8 text-center text-xs text-muted-foreground/80">
        {saraHost ? <span>Advanced Assessment &amp; Solutions · Client Portal</span> : <span>Powered by <a href="https://nine3designs.co.uk" target="_blank" rel="noopener" className="hover:text-primary">Nine3 Designs</a> · Your Vision. Our Design.</span>}
      </footer>
      </>
      )}
    </div>
  );
}

function useAct(token: string | null) {
  const act = useServerFn(portalAction);
  const qc = useQueryClient();
  return async (action: Any, success?: string) => {
    try {
      const r = await act({ data: { token, action } });
      await qc.invalidateQueries({ queryKey: ["portal", token] });
      if (success) toast.success(success);
      return r;
    } catch (e) { toast.error((e as Error).message); return null; }
  };
}

const Section = ({ title, id, children }: { title: string; id?: string; children: ReactNode }) => (
  <section id={id} className="min-w-0 overflow-hidden rounded-xl border bg-card p-4 md:rounded-md md:p-5"><h2 className="mb-3 font-heading text-base font-semibold leading-snug text-primary-deep md:mb-4 md:text-lg">{title}</h2>{children}</section>
);

/** Collapsible section: keeps the phone overview short — a title, a one-line
 *  summary, and the detail folded away until it is tapped. */
function Fold({ title, summary, children, open: startOpen = true }: { title: string; summary?: ReactNode; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border bg-card md:rounded-md">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left">
        <span className="min-w-0 truncate font-heading text-[15px] font-semibold text-primary-deep md:text-base">{title}</span>
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
          {summary}
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "" : "-rotate-90"}`} />
        </span>
      </button>
      {open && <div className="px-3.5 pb-3.5">{children}</div>}
    </section>
  );
}

/* ---------------- Standard portal · dark studio shell, menu on the left ---------------- */
const PORTAL_NAV: { v: string; l: string; icon: Any }[] = [
  { v: "overview", l: "Overview", icon: Home },
  { v: "projects", l: "Projects", icon: FolderKanban },
  { v: "quotes", l: "Quotes", icon: ClipboardList },
  { v: "proofs", l: "Proofs", icon: ImageIcon },
  { v: "files", l: "Files", icon: Download },
  { v: "invoices", l: "Invoices", icon: Receipt },
  { v: "documents", l: "Proposals & contracts", icon: FileText },
  { v: "bookcall", l: "Book a call", icon: CalendarDays },
  { v: "help", l: "Help", icon: HelpCircle },
];

const num = (v: Any) => (v === null || v === undefined || v === "" ? null : Number(v));
const isQuote = (i: Any) => String(i?.status ?? "").startsWith("quote");
const quoteOf = (pr: Any, invoices: Any[]) => {
  const own = num(pr.quote_amount);
  const inv = invoices.filter((i) => i.project_id === pr.id && isQuote(i));
  const invTotal = inv.reduce((s, i) => s + invoiceTotals((i.items ?? []) as LineItem[], i.tax_rate).total, 0);
  return { amount: own ?? (inv.length ? invTotal : null), invoices: inv, rate: num(pr.hourly_rate) };
};


/* ---------------- Status stages, colour coded ---------------- */
type Stage = { key: string; label: string; fg: string; bg: string; ring: string };

const STAGES: Record<string, Stage> = {
  active: { key: "active", label: "Active", fg: "#CFE5E7", bg: "rgba(23,75,80,.42)", ring: "rgba(141,165,167,.35)" },
  designing: { key: "designing", label: "Designing", fg: "#BFE3E6", bg: "rgba(47,124,131,.3)", ring: "rgba(47,124,131,.5)" },
  concepts: { key: "concepts", label: "Concepts ready", fg: "#E9E2D2", bg: "rgba(141,165,167,.22)", ring: "rgba(179,194,196,.4)" },
  awaiting: { key: "awaiting", label: "Awaiting payment", fg: "#F2B0A8", bg: "rgba(168,65,58,.24)", ring: "rgba(168,65,58,.45)" },
  hold: { key: "hold", label: "On hold", fg: "#EBCB84", bg: "rgba(138,107,32,.26)", ring: "rgba(138,107,32,.45)" },
  completed: { key: "completed", label: "Completed", fg: "#A6DEC2", bg: "rgba(46,107,82,.26)", ring: "rgba(46,107,82,.45)" },
};

const STAGE_ORDER = ["designing", "concepts", "active", "awaiting", "hold", "completed"];

const projectPct = (pr: Any) => {
  const ms: Any[] = pr.milestones ?? [];
  if (!ms.length) return pr.status === "completed" ? 100 : 0;
  return Math.round((ms.filter((m) => m.done).length / ms.length) * 100);
};

const isSettled = (i: Any) => ["paid", "void", "cancelled", "written_off"].includes(String(effectiveStatus(i)));

const unpaidOn = (pr: Any, invoices: Any[]) =>
  invoices
    .filter((i) => i.project_id === pr.id && !isQuote(i) && !isSettled(i))
    .reduce((s, i) => s + invoiceTotals((i.items ?? []) as LineItem[], i.tax_rate).total, 0);

const stageOf = (pr: Any, invoices: Any[]): Stage => {
  const ms: Any[] = pr.milestones ?? [];
  if (pr.status === "completed") return STAGES.completed;
  if (unpaidOn(pr, invoices) > 0) return STAGES.awaiting;
  if (pr.status === "on_hold") return STAGES.hold;
  if (ms.length && ms.every((m) => m.done)) return STAGES.concepts;
  if (projectPct(pr) > 0) return STAGES.designing;
  return STAGES.active;
};

const StageChip = ({ stage }: { stage: Stage }) => (
  <span
    className="whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em]"
    style={{ background: stage.bg, color: stage.fg, boxShadow: `inset 0 0 0 1px ${stage.ring}` }}
  >
    {stage.label}
  </span>
);
function PortalNavList({ tab, pending, onPick }: { tab: string; pending: number; onPick: (v: string) => void }) {
  return (
    <nav className="portal-nav">
      {PORTAL_NAV.map(({ v, l, icon: Icon }) => (
        <button key={v} type="button" data-active={tab === v} onClick={() => onPick(v)}>
          <Icon />
          <span className="truncate">{l}{v === "proofs" && pending ? ` (${pending})` : ""}</span>
        </button>
      ))}
    </nav>
  );
}

/* ---------------- Overview: one screen dashboard, no long scroll ---------------- */
function Overview({
  p,
  token,
  projects,
  invoices,
  go,
  openProject,
}: {
  p: Any;
  token: string | null;
  projects: Any[];
  invoices: Any[];
  go: (v: string) => void;
  openProject: (id: string) => void;
}) {
  const act = useAct(token);
  const [showAllOnb, setShowAllOnb] = useState(false);
  const [showAllPr, setShowAllPr] = useState(false);
  // Live work first so the top of the phone overview is the useful stuff.
  const ordered = (() => {
    const rank = (pr: Any) => STAGE_ORDER.indexOf(stageOf(pr, invoices).key);
    const sorted = [...projects].sort((a, b) => rank(a) - rank(b));
    return showAllPr ? sorted : sorted.slice(0, 3);
  })();
  const quoted = projects.filter((pr) => quoteOf(pr, invoices).amount !== null);
  const quoteTotal = quoted.reduce((s, pr) => s + (quoteOf(pr, invoices).amount ?? 0), 0);
  const owedList = invoices.filter((i) => !isQuote(i) && !isSettled(i));
  const owed = owedList.reduce((s, i) => s + invoiceTotals((i.items ?? []) as LineItem[], i.tax_rate).total, 0);
  const overall = projects.length ? Math.round(projects.reduce((s, pr) => s + projectPct(pr), 0) / projects.length) : 0;
  const onb: Any[] = p.onboarding ?? [];
  const todo = onb.filter((i: Any) => !i.done);
  const onbPct = onb.length ? Math.round(((onb.length - todo.length) / onb.length) * 100) : 0;
  const tile = "min-w-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.05] p-3 text-left transition hover:border-white/20 hover:bg-white/[0.08] md:rounded-2xl md:p-4";
  const tileLabel = "block truncate text-[9px] font-semibold uppercase tracking-[0.14em] text-white/45 md:text-[10px] md:tracking-[0.22em]";
  const figure = { fontFamily: "'Jost', sans-serif" } as const;

  return (
    <div className="space-y-4">
      <CompletionBanner p={p} token={token} />

      <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">
        <button type="button" onClick={() => go("projects")} className={tile}>
          <p className={tileLabel}>Projects</p>
          <p className="mt-1 text-xl font-semibold leading-none text-[#F5F1E8] md:text-2xl" style={figure}>{projects.length}</p>
          <p className="mt-1 text-[10px] leading-tight text-muted-foreground md:text-[11px]">
            {projects.filter((pr) => stageOf(pr, invoices).key === "completed").length} complete ·{" "}
            {projects.filter((pr) => stageOf(pr, invoices).key === "hold").length} on hold
          </p>
        </button>

        <button type="button" onClick={() => go("quotes")} className={tile}>
          <p className={tileLabel}>Quotes</p>
          <p className="mt-1 text-xl font-semibold leading-none text-[#F5F1E8] md:text-2xl" style={figure}>{quoted.length || "·"}</p>
          <p className="mt-1 truncate text-[10px] leading-tight text-muted-foreground md:text-[11px]">{quoted.length ? money(quoteTotal) : "Nothing quoted yet"}</p>
        </button>

        <button type="button" onClick={() => go("invoices")} className={tile}>
          <p className={tileLabel}>Invoices</p>
          <p className="mt-1 text-xl font-semibold leading-none text-[#F5F1E8] md:text-2xl" style={figure}>{invoices.length || "·"}</p>
          <p className="mt-1 truncate text-[10px] leading-tight text-muted-foreground md:text-[11px]">{owed > 0 ? `${money(owed)} outstanding` : "Nothing outstanding"}</p>
        </button>

        <div className={tile}>
          <p className={tileLabel}>Progress</p>
          <p className="mt-1 text-xl font-semibold leading-none text-[#F5F1E8] md:text-2xl" style={figure}>{overall}%</p>
          <Progress value={overall} className="mt-2 h-1.5" />
        </div>
      </div>

      <div className="grid min-w-0 gap-3 md:gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 md:space-y-4 lg:col-span-2">
          <Fold title="Your projects" summary={projects.length ? `${showAllPr ? projects.length : Math.min(3, projects.length)} of ${projects.length}` : undefined}>
            {projects.length === 0 ? (
              <Empty>No projects yet.</Empty>
            ) : (
              <>
                <ul className="space-y-2">
                  {ordered.map((pr: Any) => {
                    const stage = stageOf(pr, invoices);
                    const pct = projectPct(pr);
                    const q = quoteOf(pr, invoices);
                    const amount = q.amount !== null ? money(q.amount) : q.rate ? `£${q.rate}/hr` : "On request";
                    return (
                      <li key={pr.id}>
                        <button
                          type="button"
                          onClick={() => openProject(pr.id)}
                          className="block w-full min-w-0 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-left transition hover:border-white/25 hover:bg-white/[0.08]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="min-w-0 flex-1 truncate text-sm font-medium text-[#F5F1E8]">{pr.name}</p>
                            <StageChip stage={stage} />
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <Progress value={pct} className="h-1 flex-1" />
                            <span className="shrink-0 text-[11px] text-muted-foreground">{pct}%</span>
                            <span className="shrink-0 text-[11px] font-semibold text-[#F5F1E8]" style={figure}>{amount}</span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {projects.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPr(!showAllPr)}
                    className="mt-2.5 w-full rounded-full border border-white/12 py-2 text-[11px] font-semibold text-[#B7C2C4] transition hover:bg-white/[0.06] hover:text-[#F5F1E8]"
                  >
                    {showAllPr ? "Show fewer" : `Show all ${projects.length} projects`}
                  </button>
                )}
              </>
            )}
          </Fold>

          <Fold title="Onboarding checklist" open={todo.length > 0} summary={onb.length ? `${onb.length - todo.length}/${onb.length} done` : undefined}>
            {onb.length === 0 ? (
              <Empty>Nothing to do here yet.</Empty>
            ) : (
              <>
                {todo.length === 0 ? (
                  <p className="text-sm text-success">All done · thank you!</p>
                ) : (
                  <ul className="space-y-2">
                    {(showAllOnb ? todo : todo.slice(0, 2)).map((i: Any) => (
                      <li key={i.id}>
                        <label className="flex items-start gap-2.5 text-sm text-[#F5F1E8]">
                          <input
                            type="checkbox"
                            className="mt-0.5 accent-primary"
                            checked={i.done}
                            onChange={(e) => act({ type: "onboarding", id: i.id, done: e.target.checked })}
                          />
                          <span className="min-w-0 flex-1">{i.title}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
                {todo.length > 2 && (
                  <button type="button" onClick={() => setShowAllOnb(!showAllOnb)} className="mt-2 text-[11px] font-semibold text-[#B7C2C4] hover:text-[#F5F1E8]">
                    {showAllOnb ? "Show fewer" : `Show all ${todo.length}`}
                  </button>
                )}
              </>
            )}
          </Fold>
        </div>

        <div className="min-w-0 space-y-3 md:space-y-4">
          <QuestionnaireCard p={p} token={token} />

          <Fold title="Quotes & invoices" summary={owed > 0 ? `${money(owed)} due` : undefined}>
            <div className="space-y-2">
              <button type="button" onClick={() => go("quotes")} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left transition hover:bg-white/[0.08]">
                <span className="text-sm text-[#F5F1E8]">Quotes</span>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  {quoted.length ? `${quoted.length} · ${money(quoteTotal)}` : "None yet"}
                  <ArrowLeft className="h-3 w-3 rotate-180" />
                </span>
              </button>
              <button type="button" onClick={() => go("invoices")} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left transition hover:bg-white/[0.08]">
                <span className="text-sm text-[#F5F1E8]">Invoices</span>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  {invoices.length ? `${invoices.length} · ${money(owed)} due` : "None yet"}
                  <ArrowLeft className="h-3 w-3 rotate-180" />
                </span>
              </button>
            </div>
          </Fold>
        </div>
      </div>
    </div>
  );
}

function StandardPortal({ p, token }: { p: Any; token: string | null }) {
  const proofs = p.deliverables.filter((d: Any) => d.kind === "proof");
  const pending = proofs.filter((d: Any) => d.status === "pending").length;
  const [tab, setTab] = useState("overview");
  const [menu, setMenu] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const projects: Any[] = p.projects ?? [];
  const invoices: Any[] = p.invoices ?? [];
  const open = openId ? projects.find((pr) => pr.id === openId) ?? null : null;
  const current = PORTAL_NAV.find((n) => n.v === tab)?.l ?? "Overview";
  const go = (v: string) => { setMenu(false); setOpenId(null); setTab(v); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const openProject = (id: string) => { setMenu(false); setTab("projects"); setOpenId(id); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <div className="portal-mobile mx-auto flex w-full max-w-6xl flex-col gap-3.5 px-3 pb-24 pt-0 md:flex-row md:gap-8 md:px-6 md:py-8 md:pb-8">
      <aside className="portal-aside hidden w-60 shrink-0 rounded-2xl p-5 md:sticky md:top-8 md:block md:self-start">
        <a href="https://nine3designs.co.uk" target="_blank" rel="noopener" className="block text-center">
          <img src={LOGO_WORDMARK_LIGHT_URL} alt="Nine3 Designs" className="mx-auto h-14 w-auto" />
        </a>
        <div className="portal-who mt-4 pb-4 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-white/45">Client portal</p>
          <p className="mt-1 truncate font-heading text-sm font-semibold text-[#F5F1E8]">{p.client.company || p.client.name}</p>
          <p className="truncate text-xs text-white/45">{p.client.name}</p>
        </div>
        <div className="mt-4">
          <PortalNavList tab={open ? "projects" : tab} pending={pending} onPick={go} />
        </div>
        <p className="mt-6 text-[11px] leading-snug text-white/35">Your Vision. Our Design.</p>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-30 -mx-3 mb-3 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0b2b2e] px-3 py-2.5 shadow-[0_10px_24px_-18px_rgba(0,0,0,.9)] md:hidden">
          <a href="https://nine3designs.co.uk" target="_blank" rel="noopener" className="shrink-0">
            <img src={LOGO_WORDMARK_LIGHT_URL} alt="Nine3 Designs" className="h-10 w-auto" />
          </a>
          <button
            type="button"
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            className="flex min-w-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-[#F5F1E8]"
          >
            <Menu className="h-4 w-4 shrink-0" />
            <span className="max-w-[7rem] truncate">{open ? "Project" : current}</span>
            <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${menu ? "rotate-180" : ""}`} />
          </button>
        </div>
        {menu && (
          <>
            <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={() => setMenu(false)} aria-hidden="true" />
            <div
              className="fixed inset-x-0 z-50 max-h-[72vh] overflow-y-auto rounded-t-3xl border-t border-white/15 bg-[#0d3033] px-3 pt-3 shadow-[0_-24px_60px_-20px_rgba(0,0,0,.8)] md:hidden"
              style={{ bottom: "calc(3.6rem + env(safe-area-inset-bottom))", paddingBottom: "1rem" }}
            >
              <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/25" />
              <PortalNavList tab={open ? "projects" : tab} pending={pending} onPick={go} />
            </div>
          </>
        )}

        <div className="portal-fade">
          {open ? (
            <ProjectDetail project={open} invoices={invoices.filter((i: Any) => i.project_id === open.id)} allInvoices={invoices} onBack={() => setOpenId(null)} />
          ) : tab === "overview" ? (
            <Overview p={p} token={token} projects={projects} invoices={invoices} go={go} openProject={openProject} />
          ) : tab === "projects" ? (
            <ProjectsPanel p={p} onOpen={openProject} />
          ) : tab === "quotes" ? (
            <QuotesPanel projects={projects} invoices={invoices} onOpen={openProject} />
          ) : tab === "proofs" ? (
            <Proofs proofs={proofs} token={token} />
          ) : tab === "files" ? (
            <div className="space-y-6">
              <UploadBox token={token} kind="upload" label="Send us files (brand assets, copy, photos)" />
              <FavFileGrid p={p} token={token} files={p.deliverables.filter((d: Any) => d.kind !== "proof")} empty="No files yet · your final files will live here." />
            </div>
          ) : tab === "invoices" ? (
            <Invoices invoices={invoices} />
          ) : tab === "documents" ? (
            <Documents docs={p.proposals} token={token} client={p.client} />
          ) : tab === "bookcall" ? (
            <BookCall token={token} />
          ) : (
            <HelpCentre />
          )}
        </div>

        <footer className="mt-8 border-t border-white/10 pt-5 pb-2 text-center text-xs text-muted-foreground">
          Powered by{" "}
          <a href="https://nine3designs.co.uk" target="_blank" rel="noopener" className="text-[#B7C2C4] hover:text-[#F5F1E8]">Nine3 Designs</a>
          {" "}· Your Vision. Our Design.
        </footer>
      </div>

      {/* Phone tab bar: the four screens clients check most, then the rest of the menu */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-white/10 bg-[#0b2b2e] shadow-[0_-10px_24px_-18px_rgba(0,0,0,.9)] md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {[
          { v: "overview", l: "Home", icon: Home },
          { v: "projects", l: "Projects", icon: FolderKanban },
          { v: "quotes", l: "Quotes", icon: ClipboardList },
          { v: "invoices", l: "Invoices", icon: Receipt },
        ].map(({ v, l, icon: Icon }) => {
          const on = !open && tab === v;
          return (
            <button key={v} type="button" onClick={() => go(v)} className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold transition-colors ${on ? "text-[#F5F1E8]" : "text-white/50"}`}>
              <Icon className={`h-[21px] w-[21px] ${on ? "" : "opacity-80"}`} />
              <span>{l}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => setMenu(!menu)} className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold transition-colors ${menu ? "text-[#F5F1E8]" : "text-white/50"}`}>
          <Menu className="h-[21px] w-[21px]" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}

/* ---------------- One project: quote, description, status, steps, invoices ---------------- */
function ProjectDetail({ project: pr, invoices, allInvoices, onBack }: { project: Any; invoices: Any[]; allInvoices: Any[]; onBack: () => void }) {
  const ms = [...(pr.milestones ?? [])].sort((a: Any, b: Any) => a.position - b.position);
  const done = ms.filter((m: Any) => m.done).length;
  const pct = ms.length ? Math.round((done / ms.length) * 100) : pr.status === "completed" ? 100 : 0;
  const next = ms.find((m: Any) => !m.done);
  const late = !!next?.due_date && String(next.due_date) < todayIso();
  const q = quoteOf(pr, allInvoices);
  const deposit = num(pr.deposit_amount);
  const balance = q.amount !== null && deposit !== null ? q.amount - deposit : null;
  const quoteStatus = String(pr.quote_status ?? (q.invoices[0]?.status ?? ""));
  const quoteNote =
    quoteStatus === "accepted" ? "Quote accepted · thank you, we can get started."
      : quoteStatus === "sent" ? "Quote sent · waiting for your go ahead."
        : quoteStatus === "declined" ? "Quote declined."
          : q.amount !== null ? "Quote in preparation." : "No quote on this one yet.";

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-[#F5F1E8]/80 transition hover:bg-white/10 hover:text-[#F5F1E8]">
        <ArrowLeft className="h-3.5 w-3.5" /> All projects
      </button>

      <Section title={pr.name}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={pr.status} />
          {pr.kind === "discovery" && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">Design discovery</span>}
          {pr.due_date && <span className="rounded-full bg-cream px-2 py-0.5 text-xs text-muted-foreground">Target {fmtDate(pr.due_date)}</span>}
          {ms.length > 0 && <span className="rounded-full bg-cream px-2 py-0.5 text-xs text-muted-foreground">{done} of {ms.length} steps</span>}
        </div>
        {pr.description && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{pr.description}</p>}

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="portal-stat"><p>Quoted amount</p><p>{q.amount !== null ? money(q.amount) : q.rate ? `£${q.rate}/hr` : "On request"}</p></div>
          <div className="portal-stat"><p>Deposit{pr.deposit_paid_on ? " · paid" : ""}</p><p>{deposit !== null ? money(deposit) : "—"}</p></div>
          <div className="portal-stat"><p>Balance</p><p>{balance !== null ? money(balance) : "—"}</p></div>
        </div>
        {pr.kind === "discovery" && num(pr.full_project_price) !== null && (
          <p className="mt-2 text-xs text-muted-foreground">
            Full project price after discovery: <span className="text-[#F5F1E8]">{money(num(pr.full_project_price) as number)}</span>
            {num(pr.discovery_credit) !== null && <> · discovery fee of {money(num(pr.discovery_credit) as number)} comes off it</>}
          </p>
        )}
        <p className="mt-3 text-sm text-[#B7C2C4]">{quoteNote}{pr.quote_sent_on ? ` · sent ${fmtDate(pr.quote_sent_on)}` : ""}</p>
        {pr.pricing_notes && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{pr.pricing_notes}</p>}
      </Section>

      <Section title="Progress">
        <div className="flex items-center gap-3">
          <Progress value={pct} className="h-2" />
          <span className="w-9 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground">{pct}%</span>
        </div>
        {next ? (
          <div className={`mt-4 rounded-xl border px-4 py-3 ${late ? "border-destructive/40 bg-destructive/10" : "bg-white/[0.05]"}`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Next step</p>
            <p className="mt-1 text-sm font-medium text-[#F5F1E8]">{next.title}</p>
            {next.due_date && <p className={`text-xs ${late ? "text-destructive" : "text-muted-foreground"}`}>{late ? "Was due" : "Due"} {fmtDate(next.due_date)}</p>}
          </div>
        ) : ms.length > 0 ? (
          <p className="mt-4 rounded-xl bg-success/10 px-4 py-3 text-sm text-success">Every step signed off · thank you</p>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Steps for this project are being mapped out.</p>
        )}
        {ms.length > 0 && (
          <ol className="mt-4">
            {ms.map((m: Any, i: number) => (
              <li key={m.id} className="flex items-start gap-3 border-t border-white/10 py-2 first:border-t-0">
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${m.done ? "border-success bg-success text-white" : "border-white/25 text-muted-foreground"}`}>
                  {m.done ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                <span className={`min-w-0 flex-1 text-sm ${m.done ? "text-muted-foreground line-through" : ""}`}>{m.title}</span>
                {m.due_date && <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(m.due_date)}</span>}
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section title="Invoices for this project">
        {invoices.length === 0 ? (
          <Empty>Nothing invoiced on this project yet.</Empty>
        ) : (
          <>
          <ul className="space-y-2 md:hidden">
            {invoices.map((i: Any) => (
              <li key={i.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-[#F5F1E8]">{i.number}</p>
                  <StatusBadge status={effectiveStatus(i)} />
                </div>
                <div className="mt-1 flex items-end justify-between gap-2">
                  <p className="text-[11px] text-muted-foreground">Issued {fmtDate(i.issue_date)}</p>
                  <p className="shrink-0 text-sm font-semibold text-[#F5F1E8]">{money(invoiceTotals((i.items ?? []) as LineItem[], i.tax_rate).total)}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-xl border border-white/10 md:block">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr><th className="p-3">Invoice</th><th className="p-3">Issued</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th></tr>
              </thead>
              <tbody>
                {invoices.map((i: Any) => (
                  <tr key={i.id} className="border-t border-white/10">
                    <td className="p-3 font-medium text-[#F5F1E8]">{i.number}</td>
                    <td className="p-3 text-muted-foreground">{fmtDate(i.issue_date)}</td>
                    <td className="p-3"><StatusBadge status={effectiveStatus(i)} /></td>
                    <td className="p-3 text-right text-[#F5F1E8]">{money(invoiceTotals((i.items ?? []) as LineItem[], i.tax_rate).total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Section>
    </div>
  );
}

/* ---------------- Quotes: quoted projects + the quote documents we sent ---------------- */
function QuotesPanel({ projects, invoices, onOpen }: { projects: Any[]; invoices: Any[]; onOpen: (id: string) => void }) {
  const quoted = projects.filter((pr: Any) => {
    const q = quoteOf(pr, invoices);
    return q.amount !== null || q.invoices.length > 0 || (q.rate ?? 0) > 0;
  });
  const quoteInvoices = invoices.filter(isQuote);
  return (
    <div className="space-y-5">
      <Section title="Project quotes">
        {quoted.length === 0 ? (
          <Empty>
            <span className="block font-medium text-foreground">No project quotes yet</span>
            <span className="mt-1 block text-sm">When Natalie prices a project it lands here with the amount, what it covers and the quote status.</span>
          </Empty>
        ) : (
          <ul className="space-y-3">
            {quoted.map((pr: Any) => {
              const q = quoteOf(pr, invoices);
              const deposit = num(pr.deposit_amount);
              const status = String(pr.quote_status ?? q.invoices[0]?.status ?? "draft");
              return (
                <li key={pr.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[#F5F1E8]">{pr.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {pr.quote_sent_on ? `Sent ${fmtDate(pr.quote_sent_on)}` : "Prepared for you"}
                        {deposit !== null ? ` · ${money(deposit)} deposit` : ""}
                      </p>
                    </div>
                    <span className="text-lg font-semibold text-[#F5F1E8]" style={{ fontFamily: "'Jost', sans-serif" }}>{q.amount !== null ? money(q.amount) : q.rate ? `£${q.rate}/hr` : "On request"}</span>
                  </div>
                  {pr.description && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{pr.description}</p>}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={status} />
                    <button type="button" onClick={() => onOpen(pr.id)} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-[#F5F1E8] transition hover:bg-white/20">
                      View quote & project <ArrowLeft className="h-3 w-3 rotate-180" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {quoteInvoices.length > 0 && (
        <Section title="Quote documents">
          <ul className="space-y-3">
            {quoteInvoices.map((i: Any) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <div className="min-w-0">
                  <p className="font-medium text-[#F5F1E8]">{i.number}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Issued {fmtDate(i.issue_date)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={i.status} />
                  <span className="text-base font-semibold text-[#F5F1E8]" style={{ fontFamily: "'Jost', sans-serif" }}>
                    {money(invoiceTotals((i.items ?? []) as LineItem[], i.tax_rate).total)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/* ---------------- Projects ---------------- */
const todayIso = () => new Date().toISOString().slice(0, 10);

function ProjectsPanel({ p, onOpen }: { p: Any; onOpen: (id: string) => void }) {
  const projects: Any[] = p.projects ?? [];
  const invoices: Any[] = p.invoices ?? [];
  const [shut, setShut] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) setShut({ completed: true, hold: true, awaiting: true });
  }, []);
  if (projects.length === 0) return <Empty>No projects yet.</Empty>;
  const groups = STAGE_ORDER.map((k) => ({
    stage: STAGES[k],
    items: projects.filter((pr: Any) => stageOf(pr, invoices).key === k),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">Grouped by where each project is up to. Tap a heading to fold it away.</p>
      {groups.map((g) => {
        const closed = shut[g.stage.key] ?? false;
        return (
          <section key={g.stage.key}>
            <button
              type="button"
              onClick={() => setShut({ ...shut, [g.stage.key]: !closed })}
              aria-expanded={!closed}
              className="mb-3 flex w-full items-center justify-between gap-3 rounded-xl px-1 py-1 text-left transition hover:bg-white/[0.04]"
            >
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: g.stage.fg }} />
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em]" style={{ color: g.stage.fg }}>{g.stage.label}</span>
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-white/60">{g.items.length}</span>
              </span>
              <ChevronDown className={`h-4 w-4 text-white/50 transition-transform ${closed ? "-rotate-90" : ""}`} />
            </button>
            {!closed && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
                {g.items.map((pr: Any) => (
                  <ProjectTile key={pr.id} pr={pr} invoices={invoices} onOpen={onOpen} />
                ))}
              </div>
            )}
          </section>
        );
      })}
      <p className="pb-2 text-center text-xs text-muted-foreground">Questions about a date or a step? Book a call from the menu and we will talk it through.</p>
    </div>
  );
}

function ProjectTile({ pr, invoices, onOpen }: { pr: Any; invoices: Any[]; onOpen: (id: string) => void }) {
  const stage = stageOf(pr, invoices);
  const pct = projectPct(pr);
  const q = quoteOf(pr, invoices);
  const ms: Any[] = [...(pr.milestones ?? [])].sort((a: Any, b: Any) => a.position - b.position);
  const next = ms.find((m: Any) => !m.done) ?? null;
  return (
    <button
      type="button"
      onClick={() => onOpen(pr.id)}
      className="group flex min-w-0 flex-col rounded-xl border border-white/10 bg-white/[0.05] p-3.5 text-left transition hover:border-white/25 hover:bg-white/[0.09] md:rounded-2xl md:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-sm font-semibold text-[#F5F1E8]">{pr.name}</p>
        <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 -rotate-90 text-white/35 transition group-hover:text-white/70" />
      </div>
      <div className="mt-2"><StageChip stage={stage} /></div>
      <div className="mt-3 flex items-center gap-2">
        <Progress value={pct} className="h-1.5" />
        <span className="w-9 shrink-0 text-[11px] text-muted-foreground">{pct}%</span>
      </div>
      <p className="mt-2 text-sm font-semibold text-[#F5F1E8]" style={{ fontFamily: "'Jost', sans-serif" }}>{q.amount !== null ? money(q.amount) : q.rate ? `£${q.rate}/hr` : "Quote on request"}</p>
      <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
        {next
          ? `Next: ${next.title}${next.due_date ? ` · ${fmtDate(next.due_date)}` : ""}`
          : pr.due_date
            ? `Due ${fmtDate(pr.due_date)}`
            : ms.length
              ? "Every step signed off"
              : "Waiting on the next step"}
      </p>
    </button>
  );
}

function OnboardingList({ p, token }: { p: Any; token: string | null }) {
  const act = useAct(token);
  const items = p.onboarding;
  const pct = items.length ? Math.round((items.filter((i: Any) => i.done).length / items.length) * 100) : 0;
  return (
    <Section title="Onboarding checklist">
      {items.length === 0 ? <Empty>Nothing to do here yet.</Empty> : <>
        <div className="mb-3 flex items-center gap-3"><Progress value={pct} className="h-1.5" /><span className="text-xs text-muted-foreground">{pct}%</span></div>
        <ul className="space-y-2">
          {items.map((i: Any) => (
            <li key={i.id}><label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 accent-primary" checked={i.done} onChange={(e) => act({ type: "onboarding", id: i.id, done: e.target.checked })} />
              <span><span className={i.done ? "text-muted-foreground line-through" : ""}>{i.title}</span>{i.description && <span className="block text-xs text-muted-foreground">{i.description}</span>}</span>
            </label></li>
          ))}
        </ul>
      </>}
    </Section>
  );
}

function Proofs({ proofs, token }: { proofs: Any[]; token: string | null }) {
  if (proofs.length === 0) return <Empty>No designs waiting for review.</Empty>;
  return <div className="grid gap-6 md:grid-cols-2">{proofs.map((f) => <ProofCard key={f.id} f={f} token={token} />)}</div>;
}

function ProofCard({ f, token }: { f: Any; token: string | null }) {
  const act = useAct(token);
  const [fb, setFb] = useState("");
  const [revising, setRevising] = useState(false);
  return (
    <div className="overflow-hidden rounded-md border bg-card">
      <Preview f={f} />
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2"><div><p className="font-medium">{f.title}</p><p className="text-xs text-muted-foreground">{fmtDate(f.created_at)}</p></div><StatusBadge status={f.status} /></div>
        {f.feedback && <p className="whitespace-pre-wrap rounded bg-cream p-2 text-xs">Your notes: {f.feedback}</p>}
        {(f.history ?? []).length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-medium">Earlier versions:</span>
            {(f.history as Any[]).map((h, i) => (
              <a key={i} href={h.url ?? "#"} target="_blank" rel="noopener" className="rounded-full border px-2 py-0.5 transition-colors hover:border-primary hover:text-primary">v{i + 1}{h.at ? ` · ${fmtDate(h.at)}` : ""}</a>
            ))}
          </div>
        )}
        {f.status === "pending" && (revising ? (
          <div className="space-y-2">
            <Textarea rows={3} placeholder="What would you like changed?" value={fb} onChange={(e) => setFb(e.target.value)} />
            <div className="flex gap-2"><Button size="sm" onClick={async () => { if (await act({ type: "proof", id: f.id, decision: "revision", feedback: fb }, "Feedback sent")) setRevising(false); }}>Send feedback</Button><Button size="sm" variant="ghost" onClick={() => setRevising(false)}>Cancel</Button></div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button size="sm" onClick={() => confirm("Approve this design?") && act({ type: "proof", id: f.id, decision: "approved" }, "Design approved · thank you!")}><Check className="h-4 w-4" /> Approve</Button>
            <Button size="sm" variant="outline" onClick={() => setRevising(true)}>Request changes</Button>
          </div>
        ))}
      </div>
    </div>
  );
}

const isImage = (n?: string | null) => !!n && /\.(png|jpe?g|gif|webp|svg)$/i.test(n);

function Preview({ f }: { f: Any }) {
  const link = f.downloadUrl ?? f.url;
  if (f.url && isImage(f.file_name)) return <a href={link} download={f.file_name ?? f.title} target="_blank" rel="noopener"><img src={f.url} alt={f.title} loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-cream object-contain" /></a>;
  return <a href={link ?? "#"} download={f.file_name ?? f.title} target="_blank" rel="noopener" className="flex aspect-[4/3] items-center justify-center bg-cream text-muted-foreground"><FileText className="h-10 w-10" /></a>;
}

function FileGrid({ files, empty = "No files yet." }: { files: Any[]; empty?: string }) {
  if (files.length === 0) return <Empty>{empty}</Empty>;
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {files.map((f) => (
        <div key={f.id} className="overflow-hidden rounded-md border bg-card">
          <Preview f={f} />
          <div className="flex items-center justify-between gap-2 p-2">
            <div className="min-w-0"><p className="truncate text-sm">{f.title}</p><p className="text-xs text-muted-foreground">{f.uploaded_by === "client" ? "From you" : "From Nine3"} · {fmtDate(f.created_at)}</p></div>
            {(f.url || f.downloadUrl) && <a href={f.downloadUrl ?? f.url} download={f.file_name ?? f.title} target="_blank" rel="noopener" aria-label={`Download ${f.title}`} className="text-muted-foreground hover:text-primary"><Download className="h-4 w-4" /></a>}
          </div>
        </div>
      ))}
    </div>
  );
}

async function compressImage(file: File): Promise<File> {
  if (typeof document === "undefined") return file;
  const isJpeg = /^image\/(jpeg|jpg|webp)$/i.test(file.type);
  const isPng = /^image\/png$/i.test(file.type);
  if ((!isJpeg && !isPng) || file.size < 400_000) return file;
  try {
    const img = await createImageBitmap(file);
    const max = 2400;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    if (scale === 1 && file.size < 1_200_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const mime = isJpeg ? "image/jpeg" : "image/png";
    const quality = isJpeg ? 0.86 : undefined;
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, mime, quality));
    img.close?.();
    if (!blob || blob.size >= file.size) return file;
    const ext = isJpeg ? ".jpg" : ".png";
    return new File([blob], file.name.replace(/\.\w+$/, "") + ext, { type: mime });
  } catch {
    return file;
  }
}

function UploadBox({ token, kind, label, player, players }: { token: string | null; kind: string; label: string; player?: boolean; players?: string[] }) {
  const act = useAct(token);
  const [files, setFiles] = useState<FileList | null>(null);
  const [busy, setBusy] = useState(false);
  const [pname, setPname] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!files?.length) return;
    setBusy(true);
    for (const file of Array.from(files)) {
      const upload = await compressImage(file);
      const r = (await act({ type: "uploadUrl", fileName: upload.name })) as { path: string; uploadToken: string } | null;
      if (!r) break;
      const { error } = await supabase.storage.from("files").uploadToSignedUrl(r.path, r.uploadToken, upload);
      if (error) { toast.error(error.message); break; }
      const playerTitle = kind === "photo" && pname.trim() ? pname.trim() : undefined;
      await act({ type: "recordUpload", path: r.path, fileName: file.name, kind, title: playerTitle });
    }
    toast.success("Uploaded, thank you!");
    setFiles(null); (e.target as HTMLFormElement).reset();
    setBusy(false);
  }
  const names = files?.length ? Array.from(files).map((f) => f.name).join(", ") : "";
  return (
    <form onSubmit={go} className="upload-glass flex flex-wrap items-end gap-3 rounded-xl border border-dashed p-5">
      <div className="min-w-60 flex-1 space-y-2">
        <p className="text-sm font-medium">{label}</p>
        <label className="flex cursor-pointer flex-wrap items-center gap-2">
          <span className="file-btn inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold shadow-sm transition-transform hover:scale-105">
            <Upload className="h-3.5 w-3.5" /> Choose files
          </span>
          <span className={`max-w-full truncate text-xs ${names ? "text-foreground" : "text-muted-foreground"}`}>{names || "No file chosen"}</span>
          <input type="file" multiple className="hidden" onChange={(e) => setFiles(e.target.files)} />
        </label>
        {player && (
          <div className="w-full space-y-1">
            <Input value={pname} onChange={(e: Any) => setPname(e.target.value)} placeholder="Player's name · goes into their album" list={players && players.length ? "sps-player-options" : undefined} className="sm:max-w-xs" />
            {players && players.length > 0 && (
              <datalist id="sps-player-options">{players.map((n) => <option key={n} value={n} />)}</datalist>
            )}
          </div>
        )}
      </div>
      <Button type="submit" disabled={busy || !files?.length}><Upload className="h-4 w-4" /> {busy ? "Uploading…" : "Upload"}</Button>
    </form>
  );
}

function Invoices({ invoices }: { invoices: Any[] }) {
  if (invoices.length === 0) return <Empty>No invoices yet.</Empty>;
  return (
    <>
      {/* Phones: one card per invoice so nothing is squeezed or cut off */}
      <ul className="space-y-2 md:hidden">
        {invoices.map((i: Any) => (
          <li key={i.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 flex-1 truncate text-sm font-semibold text-[#F5F1E8]">{i.number}</p>
              <StatusBadge status={effectiveStatus(i)} />
            </div>
            <div className="mt-1 flex items-end justify-between gap-2">
              <p className="text-[11px] leading-tight text-muted-foreground">Issued {fmtDate(i.issue_date)}{i.due_date ? ` · due ${fmtDate(i.due_date)}` : ""}</p>
              <p className="shrink-0 text-sm font-semibold text-[#F5F1E8]" style={{ fontFamily: "'Jost', sans-serif" }}>{money(invoiceTotals((i.items ?? []) as LineItem[], i.tax_rate).total)}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-md border bg-card md:block">
      <table className="w-full text-sm">
        <thead className="bg-cream text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Invoice</th><th className="p-3">Issued</th><th className="p-3">Due</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th></tr></thead>
        <tbody>{invoices.map((i) => (
          <tr key={i.id} className="border-t"><td className="p-3 font-medium">{i.number}</td><td className="p-3">{fmtDate(i.issue_date)}</td><td className="p-3">{fmtDate(i.due_date)}</td><td className="p-3"><StatusBadge status={effectiveStatus(i)} /></td><td className="p-3 text-right">{money(invoiceTotals(i.items as LineItem[], i.tax_rate).total)}</td></tr>
        ))}</tbody>
      </table>
      </div>
    </>
  );
}

/* ---------------- Documents: header row, open in a viewer, sign online ---------------- */
function docBody(d: Any, client: Any) {
  const known: Record<string, string> = {
    "Client Name": client?.name ?? "",
    "Business Name": client?.company ?? "",
    "Business": client?.company ?? "",
    "Client Business": client?.company ?? "",
    "Email": client?.email ?? "",
    "Email Address": client?.email ?? "",
    "Agreement date": d.created_at ? fmtDate(d.created_at) : "",
    "Date": d.created_at ? fmtDate(d.created_at) : "",
  };
  return applyFills(d.body ?? "", known);
}

function DocSheet({ d, client, innerRef }: { d: Any; client: Any; innerRef: Any }) {
  const items = (d.items ?? []) as LineItem[];
  const total = invoiceTotals(items).total;
  const body = docBody(d, client);
  if (d.kind === "proposal" || d.kind === "contract") {
    const meta = {
      kind: d.kind,
      title: d.title ?? d.name ?? "",
      clientName: client?.name ?? "",
      business: client?.company ?? "",
      email: client?.email ?? "",
      agreementDate: d.created_at ? fmtDate(d.created_at) : undefined,
      priceTotal: items.length > 0 ? money(total) : undefined,
    };
    return <ProposalDocument ref={innerRef} meta={meta} body={body} signatureUrl={d.accepted_signature ?? undefined} />;
  }
  return (
    <div ref={innerRef} className="doc-sheet print-area mx-auto w-full max-w-[820px] bg-white px-8 py-8" style={{ color: "#131717" }}>
      <h1 className="doc-h2 text-center text-[22px] font-bold" style={{ color: "#174B50" }}>{d.title ?? d.name}</h1>
      <div className="doc-body mt-4"><Blocks blocks={parseBlocks(body)} /></div>
      <p className="mt-6 text-center text-[11px] text-[#131717]/70">Nine3 Designs · hello@nine3designs.co.uk</p>
    </div>
  );
}

function Documents({ docs, token, client }: { docs: Any[]; token: string | null; client: Any }) {
  const [view, setView] = useState<{ id: string; download: boolean } | null>(null);
  const current = view ? docs.find((d: Any) => d.id === view.id) ?? null : null;
  if (docs.length === 0) return <Empty>No proposals or contracts yet.</Empty>;
  return (
    <>
      <div className="space-y-2">
        {docs.map((d: Any) => (
          <DocRow
            key={d.id}
            d={d}
            onView={() => setView({ id: d.id, download: false })}
            onDownload={() => setView({ id: d.id, download: true })}
          />
        ))}
      </div>
      <Dialog open={!!current} onOpenChange={(v) => { if (!v) setView(null); }}>
        <DialogContent className="w-[96vw] max-w-4xl gap-0 overflow-hidden border-white/10 bg-[#0f3438] p-0 text-[#F5F1E8]">
          {current && (
            <DocViewer d={current} client={client} token={token} autoDownload={!!view?.download} onClose={() => setView(null)} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function DocRow({ d, onView, onDownload }: { d: Any; onView: () => void; onDownload: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/40">{d.kind}</p>
        <p className="truncate font-heading text-sm font-semibold text-[#F5F1E8]">{d.title}</p>
        <p className="text-[11px] text-muted-foreground">
          {d.created_at ? `Sent ${fmtDate(d.created_at)}` : ""}
          {d.status === "accepted" && d.accepted_name ? ` · signed by ${d.accepted_name}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={d.status} />
        <Button size="sm" variant="outline" onClick={onView}><FileText className="h-4 w-4" /> View</Button>
        <Button size="sm" onClick={onDownload}><Download className="h-4 w-4" /> Download</Button>
      </div>
    </div>
  );
}

function DocViewer({ d, client, token, autoDownload, onClose }: { d: Any; client: Any; token: string | null; autoDownload: boolean; onClose: () => void }) {
  const act = useAct(token);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<"" | "view" | "save">("");
  const [name, setName] = useState(String(d.accepted_name ?? ""));
  const [sig, setSig] = useState("");
  const [agree, setAgree] = useState(false);
  const [signing, setSigning] = useState(false);
  const fileName = `Nine3-${d.kind === "contract" ? "Contract" : d.kind === "proposal" ? "Proposal" : "Document"}-${client?.company || client?.name || "client"}`;
  const canSign = (d.kind === "proposal" || d.kind === "contract") && d.status === "sent";

  const viewPdf = async () => {
    if (!sheetRef.current) return;
    const tab = window.open("about:blank", "_blank");
    setBusy("view");
    try {
      await openElementAsPdf(sheetRef.current, fileName, { widthPx: 820, win: tab });
    } catch {
      tab?.close();
      toast.error("The PDF could not be opened · try Download instead.");
    }
    setBusy("");
  };
  const savePdf = async () => {
    if (!sheetRef.current) return;
    setBusy("save");
    try {
      await downloadElementAsPdf(sheetRef.current, fileName, { widthPx: 820 });
    } catch {
      toast.error("The PDF could not be made · please try again.");
    }
    setBusy("");
  };

  useEffect(() => {
    if (autoDownload && sheetRef.current) void savePdf();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex max-h-[92vh] flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <DialogTitle className="truncate font-heading text-base font-semibold text-[#F5F1E8]">{d.title}</DialogTitle>
          <p className="text-[11px] text-white/45">{d.kind}{d.created_at ? ` · sent ${fmtDate(d.created_at)}` : ""}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy !== ""} onClick={viewPdf}>
            <FileText className="h-4 w-4" /> {busy === "view" ? "Opening…" : "View PDF"}
          </Button>
          <Button size="sm" disabled={busy !== ""} onClick={savePdf}>
            <Download className="h-4 w-4" /> {busy === "save" ? "Preparing…" : "Download"}
          </Button>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full border border-white/15 p-2 text-white/70 transition hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto bg-[#0a2427] p-3 md:p-5">
        <DocSheet d={d} client={client} innerRef={sheetRef} />
      </div>

      {d.status === "accepted" ? (
        <p className="border-t border-white/10 px-4 py-3 text-xs text-success">
          Signed by {d.accepted_name} on {fmtDate(d.accepted_at)}
        </p>
      ) : canSign ? (
        <div className="border-t border-white/10 px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/45">Sign online</p>
          <div className="mt-2 grid gap-3 md:grid-cols-[1fr_1.1fr]">
            <div className="space-y-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
              <label className="flex items-start gap-2 text-[11px] leading-snug text-muted-foreground">
                <input type="checkbox" className="mt-0.5 accent-primary" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>I agree to this {d.kind === "contract" ? "contract" : "proposal"} and confirm my electronic signature is legally binding.</span>
              </label>
            </div>
            <div>
              <SignaturePad onChange={setSig} />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">Sign in the box with your finger, mouse or stylus.</p>
                <Button
                  size="sm"
                  disabled={signing || !name.trim() || !agree || !sig}
                  onClick={async () => {
                    setSigning(true);
                    await act({ type: "accept", id: d.id, name, signature: sig }, "Signed, thank you!");
                    setSigning(false);
                  }}
                >
                  {signing ? "Signing…" : "Sign & accept"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SignaturePad({ onChange }: { onChange: (v: string) => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const pt = (e: Any) => {
    const c = ref.current as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) };
  };
  const start = (e: Any) => {
    e.preventDefault();
    const g = ref.current?.getContext("2d");
    if (!g) return;
    drawing.current = true;
    const p = pt(e);
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineWidth = 2.5;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#174B50";
  };
  const move = (e: Any) => {
    if (!drawing.current) return;
    const g = ref.current?.getContext("2d");
    if (!g) return;
    const p = pt(e);
    g.lineTo(p.x, p.y);
    g.stroke();
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    const c = ref.current;
    if (c) onChange(c.toDataURL("image/png"));
  };
  const clear = () => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    g.clearRect(0, 0, c.width, c.height);
    onChange("");
  };
  return (
    <div>
      <canvas
        ref={ref}
        width={640}
        height={180}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
        className="h-[110px] w-full touch-none rounded-xl bg-white"
      />
      <button type="button" onClick={clear} className="mt-1 text-[11px] font-semibold text-[#B7C2C4] hover:text-[#F5F1E8]">Clear signature</button>
    </div>
  );
}
/* ---------------- Player photo albums ---------------- */
function playerName(title: string): string {
  const m = title.match(/^(.*?)\s+sponsored by/i);
  return (m ? m[1] : title).trim() || "Unnamed player";
}

function PhotoAlbums({ photos, empty }: { photos: Any[]; empty: string }) {
  const [openP, setOpenP] = useState<string | null>(null);
  if (photos.length === 0) return <Empty>{empty}</Empty>;
  const groups: { name: string; items: Any[] }[] = [];
  for (const ph of photos) {
    const name = playerName(ph.title ?? "");
    let g = groups.find((x) => x.name === name);
    if (!g) { g = { name, items: [] }; groups.push(g); }
    g.items.push(ph);
  }
  if (openP) {
    const g = groups.find((x) => x.name === openP);
    if (g) return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setOpenP(null)} className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/20"><ArrowLeft className="h-3.5 w-3.5" /> All players</button>
          <div>
            <h3 className="font-heading text-xl font-bold text-white">{g.name}</h3>
            <p className="text-xs text-muted-foreground">{g.items.length} {g.items.length === 1 ? "photo" : "photos"}</p>
          </div>
        </div>
        <FileGrid files={g.items} empty="No photos in this album yet." />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
      {groups.map((g) => (
        <button key={g.name} type="button" onClick={() => setOpenP(g.name)} className="fx-card group overflow-hidden rounded-xl border text-left">
          <div className="aspect-square overflow-hidden bg-black/20">
            {g.items[0]?.url ? <img src={g.items[0].url} alt={g.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : <div className="flex h-full w-full items-center justify-center text-muted-foreground"><ImageIcon className="h-6 w-6" /></div>}
          </div>
          <div className="p-3">
            <p className="truncate text-sm font-semibold text-white">{g.name}</p>
            <p className="text-xs text-muted-foreground">{g.items.length} {g.items.length === 1 ? "photo" : "photos"}</p>
          </div>
        </button>
      ))}
    </div>
  );
}

function PhotoOrganiser({ photos, token }: { photos: Any[]; token: string | null }) {
  const act = useAct(token);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  if (photos.length === 0) return null;
  const playerNames = Array.from(new Set(photos.map((ph) => playerName(ph.title ?? "")).filter(Boolean)));
  return (
    <div className="rounded-xl border border-dashed p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Tidy up albums</p>
          <p className="text-xs text-muted-foreground">Photo in the wrong place? Move it into a player's folder.</p>
        </div>
        <Button variant="outline" onClick={() => setOpen(!open)} className="shrink-0">{open ? "Done" : "Move photos"}</Button>
      </div>
      {open && (
        <div className="mt-4 space-y-2">
          {photos.map((ph) => (
            <div key={ph.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md bg-black/10">{ph.url ? <img src={ph.url} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center text-muted-foreground"><ImageIcon className="h-4 w-4" /></div>}</div>
              <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{ph.title}</p>
              <Input value={vals[ph.id] ?? ""} onChange={(e: Any) => setVals({ ...vals, [ph.id]: e.target.value })} placeholder="Player's name" list={playerNames.length ? "sps-move-options" : undefined} className="w-40 sm:w-52" />
              <Button
                variant="outline"
                disabled={busyId === ph.id || !(vals[ph.id] ?? "").trim()}
                onClick={async () => {
                  setBusyId(ph.id);
                  const name = (vals[ph.id] ?? "").trim();
                  const ok = await act({ type: "photoMove", id: ph.id, player: name }, `Filed into ${name}'s album`);
                  setBusyId(null);
                  if (ok) setVals({ ...vals, [ph.id]: "" });
                }}
              >
                {busyId === ph.id ? "Moving…" : "Move"}
              </Button>
            </div>
          ))}
          {playerNames.length > 0 && (
            <datalist id="sps-move-options">{playerNames.map((n) => <option key={n} value={n} />)}</datalist>
          )}
        </div>
      )}
    </div>
  );
}
/* ---------------- Sports weekly portal ---------------- */
function NotifBell({ p, dark, bare }: { p: Any; dark?: boolean; bare?: boolean }) {
  const key = "nine3-bell-" + p.client.id;
  const [seen, setSeen] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { setSeen(Number(localStorage.getItem(key) || 0)); }, [key]);
  if (seen === null) return null;
  const items = (p.activity ?? []).filter((a: Any) => a.actor === "studio");
  const fresh = items.filter((a: Any) => new Date(a.created_at).getTime() > seen);
  const btnTone = bare
    ? "rounded-full border bg-card p-2 text-primary-deep transition hover:bg-cream"
    : "relative rounded-full bg-white/10 p-2 text-white/80 backdrop-blur transition hover:bg-white/20 hover:text-white";
  return (
    <div className={`relative z-20 ${bare ? "flex justify-end pr-1" : "absolute right-16 top-5"}`}>
      <button type="button" onClick={() => setOpen(!open)} className={btnTone} aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {fresh.length > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold" style={{ background: "#FFD520", color: "#0A1E38" }}>{fresh.length}</span>
        )}
      </button>
      {open && (
        <div className="fx-modal absolute right-0 top-12 z-50 max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-white/10 bg-[#0A1E38]/95 p-4 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2">
            <p className="font-heading text-lg font-bold text-white">Notifications</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
          </div>
          {items.length === 0 ? <p className="mt-3 text-sm text-white/60">Nothing yet · updates will appear here.</p> : (
            <>
              <ul className="mt-3 space-y-2">
                {(fresh.length ? fresh : items.slice(0, 8)).map((a: Any) => (
                  <li key={a.id} className={`rounded-xl border px-3 py-2 text-sm ${fresh.length && new Date(a.created_at).getTime() > seen ? "border-[#FFD520]/40 bg-[#FFD520]/10 text-white" : "border-white/10 bg-white/[0.04] text-white/80"}`}>
                    <p>{a.message}</p>
                    <p className="mt-0.5 text-[11px] text-white/45">{fmtDate(a.created_at)}</p>
                  </li>
                ))}
              </ul>
              {fresh.length > 0 && (
                <Button size="sm" variant="outline" onClick={() => { localStorage.setItem(key, String(Date.now())); setSeen(Date.now()); }} className="mt-3 w-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">Mark all as read</Button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Mobile-first list of every downloadable matchday file, latest first.
function MatchdayFiles({ fixtures, onOpen }: { fixtures: Any[]; onOpen: (f: Any) => void }) {
  const [showAll, setShowAll] = useState(false);
  const files = fixtures.flatMap((f: Any) =>
    ((f.graphics ?? []) as Any[])
      .filter((g: Any) => g && g.url && g.name !== "Team sheet")
      .map((g: Any) => ({ ...g, fixture: f })),
  ).sort((a: Any, b: Any) => String(b.fixture.match_date ?? "").localeCompare(String(a.fixture.match_date ?? "")));
  if (files.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/20 bg-white/[0.04] px-5 py-6 text-center">
        <Download className="mx-auto h-6 w-6 text-white/50" />
        <p className="mt-2 text-sm font-semibold text-white">Your matchday files land here</p>
        <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-white/55">The moment Nine3 adds a graphic, it appears in this list with a download button. Tap it and the file saves straight to your phone.</p>
      </div>
    );
  }
  return (
    <>
    <ul className="grid gap-3 sm:grid-cols-2">
      {(showAll ? files : files.slice(0, 1)).map((g: Any, i: number) => {
        const name = String(g.fileName ?? g.name ?? "file");
        const image = /\.(png|jpe?g|webp|gif|avif)$/i.test(name) || /\.(png|jpe?g|webp|gif|avif)$/i.test(String(g.url ?? ""));
        return (
          <li key={`${g.fixture.id}-${g.name}-${i}`} className="overflow-hidden rounded-2xl border border-white/12 bg-white/[0.05] backdrop-blur">
            {image && <img src={g.url} alt={g.name} loading="lazy" className="h-44 w-full object-cover" />}
            <div className="p-3">
              <div className="flex items-center gap-3">
                {!image && <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06]"><FileText className="h-5 w-5 text-white/70" /></div>}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-heading text-base font-semibold text-white">{g.name}</p>
                  <p className="truncate text-xs text-white/60">{g.fixture.venue === "home" ? "vs" : "away at"} {g.fixture.opponent}</p>
                  <p className="truncate text-[11px] text-white/40">{fmtDate(g.fixture.match_date)}{g.by === "client" ? " · added by you" : " · from Nine3"}</p>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
              <a href={g.downloadUrl ?? g.url} download={name} target="_blank" rel="noopener" className="flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold uppercase tracking-widest" style={{ background: "#FFD520", color: "#0A1E38" }}>
                <Download className="h-4 w-4" /> Download
              </a>
              <button type="button" onClick={() => onOpen(g.fixture)} className="shrink-0 rounded-xl border border-white/15 px-3 py-3 text-xs font-semibold text-white/70 transition hover:bg-white/10 hover:text-white">Fixture</button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
    {files.length > 1 && (
      <button type="button" onClick={() => setShowAll(!showAll)} className="mt-3 w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-xs font-bold uppercase tracking-widest text-white/70 transition hover:bg-white/10 hover:text-white">
        {showAll ? "Show latest only" : `Show all ${files.length} files`}
      </button>
    )}
    </>
  );
}

function SportsPortal({ p, token }: { p: Any; token: string | null }) {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = p.fixtures.filter((f: Any) => f.match_date >= today);
  const past = p.fixtures.filter((f: Any) => f.match_date < today).reverse();
  const templates = p.deliverables.filter((d: Any) => d.kind === "template");
  const resources = p.deliverables.filter((d: Any) => d.uploaded_by === "client" && d.kind !== "photo");
  const archive = p.deliverables.filter((d: Any) => d.kind === "completed" || d.kind === "deliverable" || (d.kind === "proof" && d.status === "approved"));
  const proofs = p.deliverables.filter((d: Any) => d.kind === "proof" && d.status !== "approved");
  const photos = p.deliverables.filter((d: Any) => d.kind === "photo");
  const players = Array.from(new Set(photos.map((ph: Any) => playerName(ph.title ?? "")).filter(Boolean))) as string[];
  const teamPhotos = p.deliverables.filter((d: Any) => d.kind === "teamphoto");
  const cfg = (p.client.portal_prefs ?? {}).monthly_config ?? null;
  const payMonths: { key: string; label: string; paid: boolean; invoiced?: boolean; paidAt?: string | null }[] = [];
  if (cfg?.start && cfg?.count) {
    const [sy, sm] = String(cfg.start).split("-").map(Number);
    for (let i = 0; i < Number(cfg.count); i++) {
      const d = new Date(Date.UTC(sy, sm - 1 + i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const entry = ((p.client.portal_prefs?.monthly ?? {})[key] ?? {}) as Any;
      payMonths.push({ key, label: d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }), paid: !!entry.paid, invoiced: !!entry.invoiced, paidAt: entry.paid_at ?? null });
    }
  }

  const [openFx, setOpenFx] = useState<Any | null>(null);
  const [tab, setTab] = useState(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab")) || "fixtures");
  const [showAllFx, setShowAllFx] = useState(false);
  const [showAllPast, setShowAllPast] = useState(false);
  const [reqOpen, setReqOpen] = useState(false);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [pickFx, setPickFx] = useState(false);
  const nowD = new Date();
  const curKey = `${nowD.getUTCFullYear()}-${String(nowD.getUTCMonth() + 1).padStart(2, "0")}`;
  const curPay = payMonths.find((m) => m.key === curKey);
  const payOverdue = !!curPay && !curPay.paid;
  const payPaid = !!curPay && curPay.paid;
  // "Paid · thank you" banner only shows for a week after the payment was marked.
  const paidStamp = curPay?.paidAt ? new Date(`${curPay.paidAt}T00:00:00`).getTime() : 0;
  const showPaidBanner = payPaid && Date.now() - paidStamp < 7 * 86400000;
  const next = upcoming[0];
  const nextKit = next ? (next.venue === "home" ? p.client.home_kit : p.client.away_kit) : null;
  const nextGfx = next ? ((next.graphics ?? []) as { name: string; done: boolean }[]) : [];
  const gfxDone = nextGfx.filter((x) => x.done).length;
  // Recent studio drops so the club can see at a glance that new files are waiting.
  const newFiles = (p.activity ?? [])
    .filter((a: Any) => a.actor === "studio" && /(studio added|uploaded|shared)/i.test(String(a.message ?? "")))
    .filter((a: Any) => Date.now() - new Date(a.created_at).getTime() < 14 * 86400000)
    .slice(0, 2);

  const tabs = [
    { v: "fixtures", l: "FIXTURES" },
    { v: "proofs", l: "PLAYER PHOTOS" },
    { v: "teamphotos", l: "TEAM PHOTOS" },
    { v: "files", l: "GRAPHICS" },
    { v: "payments", l: "PAYMENTS" },
    { v: "todo", l: "TO-DO" },
  ];

  return (
    <div className="space-y-8 font-body" style={{ "--font-heading": "'League Spartan', 'Anton', sans-serif", fontFamily: "'Outfit', ui-sans-serif, sans-serif" } as Any}>
      {next && (
        <section onClick={() => setOpenFx(next)} className={`sports-hero portal-fade relative cursor-pointer overflow-hidden rounded-2xl p-6 text-white md:p-8 ${next.venue === "away" ? "hero-away" : ""}`} style={next.venue === "away" ? ({ "--hero-bg": "linear-gradient(160deg,#4A0F1D 0%,#6E2133 55%,#8E3247 100%)" } as Any) : undefined}>
          <div className="hero-bg-lines" aria-hidden="true" />
          <button type="button" onClick={(e: Any) => { e.stopPropagation(); setTab("fixtures"); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="absolute right-5 top-5 z-10 rounded-full bg-white/10 p-2 text-white/80 backdrop-blur transition hover:bg-white/20 hover:text-white" aria-label="Back to dashboard"><Home className="h-5 w-5" /></button>
          <div className="relative z-10 inline-block" onClick={(e: Any) => e.stopPropagation()}><NotifBell p={p} dark /></div>
          <p className="eyebrow" style={{ color: "#FFD520" }}>Next match · {fmtDate(next.match_date)}</p>
          <div className="relative mt-2 flex items-center gap-4">
            {p.client.home_kit?.badge && <img src={p.client.home_kit.badge} alt="Team badge" className="h-14 w-14 rounded-xl bg-white/10 object-contain p-1 ring-1 ring-white/25 md:h-16 md:w-16" />}
            <div>
              <h2 className="font-heading text-4xl font-bold tracking-tight md:text-5xl" style={{ fontFamily: "'League Spartan', sans-serif" }}>{p.client.company || p.client.name}</h2>
              <div className="hero-underline mt-2" />
            </div>
          </div>
          <p className="mt-4 text-lg font-medium">
            {next.venue === "home" ? "vs" : "away at"} {next.opponent}
            <span className="ml-2 text-sm opacity-75">{next.venue === "home" ? "Home" : "Away"}{next.competition ? ` · ${next.competition}` : ""}</span>
          </p>
          <div className="relative mt-3 flex items-center gap-3">
            {(["primary", "secondary"] as const).filter((c) => nextKit?.[c]).map((c) => (
              <span key={c} className="h-6 w-6 rounded-sm border-2 border-white/70 shadow-sm" style={{ background: nextKit[c] }} title={nextKit[c]} />
            ))}
            <span className="text-xs uppercase tracking-widest opacity-80">{next.venue === "home" ? "Home colours" : "Away colours"}</span>
          </div>
          {nextGfx.length > 0 && (
            <div className="relative mt-4 max-w-xs">
              <div className="mb-1 flex justify-between text-xs opacity-80"><span>Matchday graphics</span><span>{gfxDone}/{nextGfx.length} ready</span></div>
              <Progress value={(gfxDone / nextGfx.length) * 100} />
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-widest" style={{ color: "#FFD520" }}>Tap here for your graphics</p>
            </div>
          )}
        </section>
      )}
      {payOverdue && (
        <button type="button" onClick={() => { setTab("payments"); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="portal-fade flex w-full items-center justify-between gap-3 rounded-2xl border border-red-300/40 bg-red-500/15 px-5 py-4 text-left backdrop-blur transition hover:bg-red-500/25">
          <span>
            <span className="block text-sm font-bold uppercase tracking-widest text-red-200">Payment overdue</span>
            <span className="block text-xs text-red-100/80">{curPay?.label} is past due · tap here to view payments</span>
          </span>
          <span className="rounded-full bg-red-400/90 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-[#2A0B0B]">View</span>
        </button>
      )}
      {showPaidBanner && curPay && (
        <div className="portal-fade flex w-full items-center justify-between gap-3 rounded-2xl border border-emerald-300/30 bg-emerald-400/10 px-5 py-4 backdrop-blur">
          <span className="text-sm font-semibold uppercase tracking-widest text-emerald-200">{curPay.label} · paid · thank you</span>
          <Check className="h-5 w-5 text-emerald-300" />
        </div>
      )}
      {newFiles.length > 0 && (
        <div className="portal-fade flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FFD520]/35 bg-[#FFD520]/10 px-5 py-4 backdrop-blur">
          <div className="min-w-0">
            <p className="text-sm font-bold uppercase tracking-widest" style={{ color: "#FFD520" }}>New files from Nine3</p>
            <p className="mt-0.5 truncate text-xs text-white/75">{newFiles[0].message}</p>
          </div>
          <button
            type="button"
            onClick={() => { setTab("fixtures"); setTimeout(() => document.getElementById("matchday-files")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }}
            className="flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest"
            style={{ background: "#FFD520", color: "#0A1E38" }}
          >
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      )}

      {!next && <NotifBell p={p} bare />}
      {pickFx && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm md:items-center" onClick={() => setPickFx(false)}>
          <div className="fx-modal max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-[#0A1E38]/95 p-6 shadow-2xl backdrop-blur-xl md:rounded-2xl" onClick={(e: Any) => e.stopPropagation()}>
            <p className="eyebrow" style={{ color: "#FFD520" }}>Pick a fixture</p>
            <h3 className="mt-1 font-heading text-2xl font-bold tracking-tight text-white">Add team sheet info</h3>
            <p className="mt-1 text-xs text-muted-foreground">Choose any upcoming match — team sheets are not limited to the next fixture.</p>
            <ul className="mt-4 space-y-2">
              {upcoming.map((f: Any) => {
                const pd = new Date(`${f.match_date}T00:00:00`);
                return (
                  <li key={f.id}>
                    <button type="button" onClick={() => { setPickFx(false); setOpenFx(f); }} className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-left transition hover:bg-white/[0.08]">
                      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg border border-white/10 bg-white/[0.06]">
                        <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: "#FFD520" }}>{pd.toLocaleDateString("en-GB", { month: "short" })}</span>
                        <span className="font-heading text-base font-bold leading-none text-white">{pd.getDate()}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{f.venue === "home" ? "vs" : "away at"} {f.opponent}</p>
                        <p className="text-xs text-white/50">{f.competition || "Fixture"}</p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <Button variant="ghost" onClick={() => setPickFx(false)} className="mt-4 text-white/70 hover:bg-white/10 hover:text-white">Cancel</Button>
          </div>
        </div>
      )}
      <Tabs value={tab} onValueChange={(v: string) => setTab(v)}>
        <MobileTabs tabs={tabs} value={tab} onChange={setTab} />
        <TabsList className="mb-8 hidden flex-wrap md:flex">
          {tabs.map((t) => <TabsTrigger key={t.v} value={t.v}>{t.l}</TabsTrigger>)}
        </TabsList>

        <TabsContent value="fixtures" className="mt-0 space-y-8">
          <Section title="Your files" id="matchday-files">
            <MatchdayFiles fixtures={[...upcoming, ...past.slice(-8)]} onOpen={setOpenFx} />
          </Section>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-md border bg-card p-5">
              <p className="eyebrow mb-3">Quick actions</p>
              <div className="flex flex-col gap-2">
                <Button variant="outline" onClick={() => setReqOpen(true)} className="h-14 justify-start rounded-xl text-base font-semibold uppercase tracking-wide"><Plus className="h-5 w-5" /> New graphic request</Button>
                <Button variant="outline" onClick={() => (upcoming.length > 1 ? setPickFx(true) : next && setOpenFx(next))} disabled={!next} className="h-14 justify-start rounded-xl text-base font-semibold uppercase tracking-wide"><Plus className="h-5 w-5" /> Add team sheet</Button>
                <Button variant="outline" onClick={() => setScoreOpen(true)} className="h-14 justify-start rounded-xl text-base font-semibold uppercase tracking-wide"><Plus className="h-5 w-5" /> Submit score</Button>
                {!next && <p className="text-xs text-muted-foreground">No upcoming fixture yet · team sheets attach to a fixture.</p>}
              </div>
            </div>
            <Kit label="Kit colours" k={p.client.home_kit} away={p.client.away_kit} />
          </div>
          <Section title="Upcoming fixtures">
            {upcoming.length === 0 ? <Empty>No upcoming fixtures.</Empty> : (
              <>
                <ul className="grid gap-3 sm:grid-cols-2">{(showAllFx ? upcoming : upcoming.slice(0, 2)).map((f: Any) => <Fixture key={f.id} f={f} client={p.client} onOpen={() => setOpenFx(f)} />)}</ul>
                {upcoming.length > 2 && (
                  <button type="button" onClick={() => setShowAllFx(!showAllFx)} className="mt-1 text-sm font-medium text-primary underline-offset-4 hover:underline">{showAllFx ? "See fewer" : `See all ${upcoming.length} fixtures`}</button>
                )}
              </>
            )}
          </Section>
          {past.length > 0 && (
            <Section title="Previous fixtures">
              <ul className="grid gap-3 sm:grid-cols-2">{(showAllPast ? past : past.slice(0, 1)).map((f: Any) => <Fixture key={f.id} f={f} client={p.client} onOpen={() => setOpenFx(f)} />)}</ul>
              {past.length > 1 && (
                <button type="button" onClick={() => setShowAllPast(!showAllPast)} className="mt-3 w-full rounded-md border bg-card px-4 py-2.5 text-sm font-medium text-primary transition hover:bg-cream">
                  {showAllPast ? "Show latest only" : `Show ${past.length - 1} earlier fixture${past.length - 1 === 1 ? "" : "s"}`}
                </button>
              )}
            </Section>
          )}
        </TabsContent>

        <TabsContent value="todo" className="mt-0 space-y-8">
          <WhatNew p={p} token={token} />
          <TodoList p={p} token={token} />
          <NotesCard p={p} token={token} />
        </TabsContent>

        <TabsContent value="teamphotos" className="mt-0 space-y-8">
          <Section title="Team photos">
            <div className="space-y-4">
              <UploadBox token={token} kind="teamphoto" label="Upload team photos (group shots, celebrations, behind the scenes)" />
              <FileGrid files={teamPhotos} empty="No team photos uploaded yet." />
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="proofs" className="mt-0 space-y-8">
          <Section title="Player photos">
            <div className="space-y-4">
              <UploadBox token={token} kind="photo" label="Upload player photos" player players={players} />
              <PhotoOrganiser photos={photos} token={token} />
              <PhotoAlbums photos={photos} empty="No player photos uploaded yet." />
            </div>
          </Section>
          {proofs.length > 0 && (
            <Section title="Design proofs">
              <Proofs proofs={proofs} token={token} />
            </Section>
          )}
        </TabsContent>

        <TabsContent value="files" className="mt-0 space-y-8">
          <Section title="Templates"><FileGrid files={templates} empty="No templates shared yet." /></Section>
          <Section title="Resource photos">
            <div className="space-y-4">
              <UploadBox token={token} kind="resource" label="Upload sponsor logos or match photos" />
              <FileGrid files={resources} empty="No photos uploaded yet." />
            </div>
          </Section>
          <Section title="Favourites">
            <FavFileGrid p={p} token={token} files={archive} empty="Finished graphics will appear here." />
          </Section>
        </TabsContent>

        <TabsContent value="payments" className="mt-0">
          <Section title="Monthly package">
            {p.client.monthly_fee && <p className="mb-4 text-sm text-muted-foreground">Monthly package: <span className="font-medium text-foreground">{money(p.client.monthly_fee)}</span></p>}
            {payMonths.length === 0 ? <Empty>Payment plan coming soon.</Empty> : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {payMonths.map((m: Any) => (
                  <li key={m.key} className={`flex items-center justify-between rounded-md border px-4 py-3 text-sm ${m.paid ? "border-success/40 bg-success/5" : ""}`}>
                    <span className="font-medium">{m.label}</span>
                    <span className={`text-xs font-medium ${m.paid ? "text-success" : "text-muted-foreground"}`}>{m.paid ? "Paid" : "Upcoming"}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </TabsContent>

      </Tabs>
      {openFx && <FxModal f={openFx} token={token} onClose={() => setOpenFx(null)} />}
      {reqOpen && <ReqModal token={token} onClose={() => setReqOpen(false)} />}
      {scoreOpen && <ScoreModal p={p} token={token} onClose={() => setScoreOpen(false)} />}
    </div>
  );
}

function Kit({ label, k, away }: { label: string; k: Any; away?: Any }) {
  const cols = (["primary", "secondary", "accent"] as const).filter((c) => k?.[c]);
  const acols = away ? (["primary", "secondary", "accent"] as const).filter((c) => away?.[c]) : [];
  const block = (kit: Any, list: typeof cols, title?: string) => (
    <div>
      {title && <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>}
      {kit?.badge && <img src={kit.badge} alt={`${title ?? label} badge`} className="mb-3 h-16 w-16 rounded-md border bg-white object-contain" />}
      {list.length === 0 ? <p className="text-sm text-muted-foreground">Not set yet.</p> : (
        <div className="flex flex-wrap gap-3">{list.map((c) => (
          <div key={c} className="text-center"><div className="h-12 w-12 rounded-md border" style={{ background: kit[c] }} /><p className="mt-1 text-xs capitalize text-muted-foreground">{c}</p><p className="text-[10px] uppercase text-muted-foreground">{kit[c]}</p></div>
        ))}</div>
      )}
      {kit?.notes && !/^[v]?#[0-9a-f]{3,8}/i.test(String(kit.notes)) && <p className="mt-3 text-sm text-muted-foreground">{kit.notes}</p>}
    </div>
  );
  return (
    <div className="rounded-md border bg-card p-5">
      <p className="eyebrow mb-3">{label}</p>
      <div className={away ? "grid grid-cols-2 gap-4" : ""}>
        {block(k, cols, away ? "Home" : undefined)}
        {away && block(away, acols, "Away")}
      </div>
    </div>
  );
}

function Fixture({ f, client, onOpen }: { f: Any; client?: Any; onOpen?: () => void }) {
  const g = (f.graphics ?? []) as { name: string; done: boolean; url?: string; downloadUrl?: string; fileName?: string; by?: string; text?: string }[];
  const sheet = g.find((x) => x && x.name === "Team sheet") ?? null;
  const chips = g.filter((x) => x && x.name !== "Team sheet");
  const done = chips.filter((x) => x.done).length;
  const kit = client ? (f.venue === "home" ? client.home_kit : client.away_kit) : null;
  const dots = kit ? (["primary", "secondary"] as const).filter((c) => kit[c]) : [];
  const d = new Date(`${f.match_date}T00:00:00`);
  const pct = chips.length ? Math.round((done / chips.length) * 100) : 0;
  return (
    <li
      className="fx-card flex cursor-pointer gap-4 rounded-xl border p-4"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter") onOpen?.(); }}
    >
      <div className="fx-date flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-white/10 bg-white/[0.06]">
        <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "#FFD520" }}>{d.toLocaleDateString("en-GB", { month: "short" })}</p>
        <p className="font-heading text-xl font-bold leading-none">{d.getDate()}</p>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-heading font-semibold tracking-tight">
            {f.venue === "home" ? "vs" : "away at"} {f.opponent}
          </p>
          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${f.venue === "home" ? "border-[#FFD520]/40 bg-[#FFD520]/10 text-[#FFD520]" : "border-sky-400/40 bg-sky-400/10 text-sky-300"}`}>
            {f.venue}{f.competition ? ` · ${f.competition}` : ""}
          </span>
        </div>
        {dots.length > 0 && (
          <span className="mt-1.5 flex gap-1">{dots.map((c) => <span key={c} className="h-2.5 w-2.5 rounded-full border border-white/40" style={{ background: kit[c] }} />)}</span>
        )}
        <div className="mt-2.5 flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: "#FFD520" }} /></div>
          <span className="text-[11px] text-white/60">{done}/{chips.length} ready</span>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">{chips.map((x, i) => (
          x.done && x.url ? (
            <a key={i} href={x.downloadUrl ?? x.url} download={x.fileName ?? x.name} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-1 text-xs font-medium text-success transition-transform hover:scale-105" title="Tap to download">
              <Download className="h-3 w-3" />{x.name}
            </a>
          ) : (
            <span key={i} className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${x.done ? "bg-success/15 text-success" : "bg-white/[0.06] text-white/50"}`}>{x.done && <Check className="h-3 w-3" />}{x.name}{x.text ? ` · ${x.text}` : ""}</span>
          )
        ))}</div>
        {sheet && (sheet.text || sheet.url) && (
          <p className="mt-2 text-[11px] text-white/50">Team sheet {sheet.text ? "info added" : ""}{sheet.text && sheet.url ? " · " : ""}{sheet.url ? "file uploaded" : ""}</p>
        )}
      </div>
    </li>
  );
}

function FxModal({ f, token, onClose }: { f: Any; token: string | null; onClose: () => void }) {
  const act = useAct(token);
  const g = (f.graphics ?? []) as Any[];
  const sheet = g.find((x) => x && x.name === "Team sheet") ?? null;
  const [text, setText] = useState<string>(sheet?.text ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const d = new Date(`${f.match_date}T00:00:00`);
  async function save() {
    setBusy(true);
    let path: string | undefined;
    if (file) {
      const r = (await act({ type: "uploadUrl", fileName: file.name })) as { path: string; uploadToken: string } | null;
      if (!r) { setBusy(false); return; }
      const { error } = await supabase.storage.from("files").uploadToSignedUrl(r.path, r.uploadToken, file);
      if (error) { toast.error(error.message); setBusy(false); return; }
      path = r.path;
    }
    const ok = await act({ type: "fixtureSheet", id: f.id, text: text.trim() || undefined, path, fileName: file?.name }, "Team sheet saved · thank you!");
    if (ok) onClose();
    setBusy(false);
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm md:items-center" onClick={onClose}>
      <div className="fx-modal max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-[#0A1E38]/95 p-6 shadow-2xl backdrop-blur-xl md:rounded-2xl" onClick={(e: Any) => e.stopPropagation()}>
        <p className="eyebrow" style={{ color: "#FFD520" }}>{d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
        <div className="mt-1 flex items-start justify-between gap-3">
          <h3 className="font-heading text-2xl font-bold tracking-tight text-white">{f.venue === "home" ? "vs" : "away at"} {f.opponent}</h3>
          <button type="button" onClick={onClose} className="rounded-full p-1 text-white/60 transition-colors hover:bg-white/10 hover:text-white" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${f.venue === "home" ? "border-[#FFD520]/40 bg-[#FFD520]/10 text-[#FFD520]" : "border-sky-400/40 bg-sky-400/10 text-sky-300"}`}>{f.venue}</span>
          {f.competition && <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/70">{f.competition}</span>}
          {sheet?.url && <a href={sheet.url} target="_blank" rel="noopener" className="flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-[10px] font-semibold text-success"><Download className="h-3 w-3" />Current team sheet</a>}
        </div>
        {f.notes && <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.05] p-3 text-xs text-white/70">{f.notes}</p>}

        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/60">Matchday graphics</p>
          <p className="mt-1 text-xs text-muted-foreground">Upload or download each week’s graphics here · both the club and the studio use these slots.</p>
          <ul className="mt-3 space-y-2">
            {((normalizeGraphics(f.graphics) as Any[]).slice().sort((a: Any, b: Any) => {
              // Anything you can actually download comes first, then the usual slot order.
              if (!!a.url !== !!b.url) return a.url ? -1 : 1;
              const ai = FX_SLOTS.indexOf(a.name);
              const bi = FX_SLOTS.indexOf(b.name);
              return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
            })).map((x) => {
              const isSheet = x.name === "Team sheet";
              const hasFile = !!x.url;
              const hasSomething = x.done || hasFile || !!x.text;
              return (
                <li key={x.name} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{x.name}</p>
                    <p className="text-[11px] text-white/50">
                      {hasFile ? `Ready to download${x.by === "client" ? " · added by you" : " · from Nine3"}` : isSheet && x.text ? "Info added" : hasSomething ? "Marked ready" : "Waiting"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {hasFile && (
                      <a href={x.downloadUrl ?? x.url} download={x.fileName ?? x.name} target="_blank" rel="noopener" onClick={(e: Any) => e.stopPropagation()} className="flex items-center gap-1 rounded-full bg-success/15 px-3 py-2 text-xs font-semibold text-success transition-transform hover:scale-105">
                        <Download className="h-3.5 w-3.5" /> Download
                      </a>
                    )}
                    {isSheet ? (
                      <span className="rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-white/70">Add below</span>
                    ) : !hasFile ? (
                      // The club downloads from here; Nine3 does the uploading in the studio.
                      <span className="rounded-full border border-white/10 px-3 py-1.5 text-xs font-semibold text-white/35">Not ready yet</span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {busy && <p className="mt-2 text-xs text-white/60">Working…</p>}
        </div>

        <div className="mt-5 space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-white/60">Team sheet · squad list & notes</label>
          <Textarea rows={4} value={text} onChange={(e: Any) => setText(e.target.value)} placeholder="Squad list, formations, availability, kick-off notes…" className="fx-sheet-input" />
        </div>
        <label className="mt-4 flex cursor-pointer flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A2547] shadow-sm transition-transform hover:scale-105"><Upload className="h-3.5 w-3.5" /> Choose file</span>
          <span className={`max-w-full truncate text-xs ${file ? "text-white" : "text-white/50"}`}>{file ? file.name : "Optional: attach a team sheet file (PDF or image)"}</span>
          <input type="file" className="hidden" onChange={(e: Any) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <div className="mt-6 flex gap-2">
          <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save team sheet"}</Button>
          <Button variant="ghost" onClick={onClose} className="text-white/70 hover:bg-white/10 hover:text-white">Cancel</Button>
        </div>
      </div>
    </div>
  );
}

function TodoList({ p, token }: { p: Any; token: string | null }) {
  const act = useAct(token);
  const [title, setTitle] = useState("");
  const tasks: Any[] = p.tasks ?? [];
  return (
    <Section title="Graphics to-do list">
      <form
        onSubmit={async (e: Any) => { e.preventDefault(); if (!title.trim()) return; const ok = await act({ type: "taskAdd", title: title.trim() }, "Added to the list"); if (ok) setTitle(""); }}
        className="mb-4 flex gap-2"
      >
        <Input value={title} onChange={(e: Any) => setTitle(e.target.value)} placeholder="Add something to the list…" />
        <Button type="submit" variant="outline"><Plus className="h-4 w-4" /> Add</Button>
      </form>
      {tasks.length === 0 ? <Empty>Nothing on the list yet.</Empty> : (
        <ul className="space-y-2">
          {tasks.map((tk: Any) => (
            <li key={tk.id} className="flex items-start gap-3 rounded-md border bg-card p-4">
              <button type="button" aria-label={tk.status === "done" ? "Mark as not done" : "Mark as done"} onClick={() => act({ type: "taskDone", id: tk.id, done: tk.status !== "done" })} className={`mt-0.5 rounded-full border p-0.5 transition ${tk.status === "done" ? "border-success bg-success text-white" : "border-muted-foreground/40 hover:border-primary"}`}><Check className="h-3.5 w-3.5" /></button>
              <div className="min-w-0 flex-1">
                <p className={`font-medium ${tk.status === "done" ? "text-muted-foreground line-through" : ""}`}>{tk.title}</p>
                {tk.notes && <p className="text-sm text-muted-foreground">{tk.notes}</p>}
                <p className="mt-1 text-xs capitalize text-muted-foreground">{tk.priority} priority{tk.due_date ? ` · by ${fmtDate(tk.due_date)}` : ""}</p>
              </div>
              <button type="button" aria-label="Remove item" onClick={() => { if (confirm("Remove this item?")) act({ type: "taskDelete", id: tk.id }, "Removed"); }} className="rounded-full p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function NotesCard({ p, token }: { p: Any; token: string | null }) {
  const act = useAct(token);
  const [text, setText] = useState<string>(p.client.notes ?? "");
  return (
    <Section title="Notes">
      <Textarea rows={5} value={text} onChange={(e: Any) => setText(e.target.value)} placeholder="Anything you want the studio to know…" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={() => act({ type: "clientNote", text }, "Notes saved")} disabled={text === (p.client.notes ?? "")}>Save notes</Button>
        <p className="text-xs text-muted-foreground">You and the studio can both edit this.</p>
      </div>
    </Section>
  );
}

function ReqModal({ token, onClose }: { token: string | null; onClose: () => void }) {
  const act = useAct(token);
  const [what, setWhat] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    if (!what.trim()) return;
    setBusy(true);
    const ok = await act({ type: "newRequest", title: what.trim(), notes: notes.trim() || undefined }, "Request sent · we'll get straight on it");
    if (ok) onClose();
    setBusy(false);
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm md:items-center" onClick={onClose}>
      <div className="fx-modal max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-[#0A1E38]/95 p-6 shadow-2xl backdrop-blur-xl md:rounded-2xl" onClick={(e: Any) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-heading text-2xl font-bold tracking-tight text-white">New graphic request</h3>
          <button type="button" onClick={onClose} className="rounded-full p-1 text-white/60 transition-colors hover:bg-white/10 hover:text-white" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-5 space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-white/60">What do you need?</label>
          <Input value={what} onChange={(e: Any) => setWhat(e.target.value)} placeholder="e.g. Matchday graphic for Saturday" className="fx-sheet-input" />
        </div>
        <div className="mt-4 space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-white/60">Details</label>
          <Textarea rows={4} value={notes} onChange={(e: Any) => setNotes(e.target.value)} placeholder="Names, date, anything specific…" className="fx-sheet-input" />
        </div>
        <div className="mt-6 flex gap-2">
          <Button onClick={send} disabled={busy || !what.trim()}>{busy ? "Sending…" : "Send request"}</Button>
          <Button variant="ghost" onClick={onClose} className="text-white/70 hover:bg-white/10 hover:text-white">Cancel</Button>
        </div>
      </div>
    </div>
  );
}

function ScoreModal({ p, token, onClose }: { p: Any; token: string | null; onClose: () => void }) {
  const act = useAct(token);
  const fixtures: Any[] = [...(p.fixtures ?? [])].reverse();
  const [fxId, setFxId] = useState<string>(() => (fixtures[fixtures.length - 1]?.id ?? ""));
  const [score, setScore] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    if (!fxId || !score.trim()) return;
    setBusy(true);
    const ok = await act({ type: "fixtureResult", id: fxId, score: score.trim() }, "Score submitted · thank you!");
    if (ok) onClose();
    setBusy(false);
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm md:items-center" onClick={onClose}>
      <div className="fx-modal max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-[#0A1E38]/95 p-6 shadow-2xl backdrop-blur-xl md:rounded-2xl" onClick={(e: Any) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-heading text-2xl font-bold tracking-tight text-white">Submit a score</h3>
          <button type="button" onClick={onClose} className="rounded-full p-1 text-white/60 transition-colors hover:bg-white/10 hover:text-white" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-5 space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-white/60">Which match?</label>
          <select value={fxId} onChange={(e: Any) => setFxId(e.target.value)} className="fx-sheet-input">
            {fixtures.map((f: Any) => <option key={f.id} value={f.id}>{new Date(`${f.match_date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {f.venue === "home" ? "vs" : "away at"} {f.opponent}</option>)}
          </select>
        </div>
        <div className="mt-4 space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-white/60">Final score</label>
          <Input value={score} onChange={(e: Any) => setScore(e.target.value)} placeholder="e.g. 3-1 (us first)" className="fx-sheet-input" />
        </div>
        <div className="mt-6 flex gap-2">
          <Button onClick={send} disabled={busy || !fxId || !score.trim()}>{busy ? "Sending…" : "Submit score"}</Button>
          <Button variant="ghost" onClick={onClose} className="text-white/70 hover:bg-white/10 hover:text-white">Cancel</Button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Portal experience upgrades ---------------- */
function PortalLoader() {
  return (
    <div className="portal-load">
      <div className="portal-load-grid" aria-hidden="true" />
      <div className="portal-load-inner">
        <div className="load-orb relative flex items-center justify-center rounded-full">
          <img src={LOGO_MARK_WHITE_URL} alt="Nine3 Designs" className="portal-logo-load h-20 w-auto md:h-24" />
        </div>
        <p className="portal-load-brand mt-8">Nine3 Designs · Client Portal</p>
        <p className="load-eyebrow mt-2">Preparing your portal</p>
        <div className="load-bar mt-5"><span /></div>
      </div>
      <p className="portal-load-foot">Powered by Nine3 Designs · Your Vision. Our Design.</p>
    </div>
  );
}
const CONFETTI_COLORS = ["#174B50", "#B7C2C4", "#7EC8E3", "#F5F1E8", "#0E55AF", "#EFECE5"];

function Confetti({ count = 90 }: { count?: number }) {
  const [pieces] = useState(() => Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 0.8,
    dur: 2.2 + Math.random() * 1.6,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  })));
  const [gone, setGone] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGone(true), 4500); return () => clearTimeout(t); }, []);
  if (gone) return null;
  return <>{pieces.map((p, i) => <span key={i} className="confetti-piece" style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }} />)}</>;
}

function pickTab(v: string) {
  document.querySelector<HTMLButtonElement>(`[role="tab"][value="${v}"], [data-value="${v}"]`)?.click();
}

function CompletionBanner({ p }: { p: Any; token: string | null }) {
  const projects = (p.projects ?? []).filter((pr: Any) => (pr.milestones ?? []).length > 0);
  const completed = projects.filter((pr: Any) => pr.status === "completed" || (pr.milestones ?? []).every((m: Any) => m.done));
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => { if (completed.length > 0) setCelebrate(true); }, [completed.length]);
  if (completed.length === 0) return null;
  const pr = completed[0];
  return (
    <section className="pop-in relative overflow-hidden rounded-md border bg-primary-deep p-6 text-primary-foreground">
      {celebrate && <Confetti />}
      <div className="relative z-10 flex flex-wrap items-center gap-4">
        <PartyPopper className="h-9 w-9 shrink-0" />
        <div className="min-w-60 flex-1">
          <p className="eyebrow opacity-70">Project complete</p>
          <h3 className="font-heading text-2xl font-semibold">{pr.name} is wrapped!</h3>
          <p className="mt-1 text-sm opacity-80">Everything's signed off · your final files are yours to keep. Download them below or save your favourites.</p>
        </div>
        <Button size="sm" onClick={() => pickTab("files")}><Download className="h-4 w-4" /> Download centre</Button>
      </div>
    </section>
  );
}

function WhatNew({ p }: { p: Any; token: string | null }) {
  const key = "nine3-seen-" + p.client.id;
  const [seen, setSeen] = useState<number | null>(null);
  useEffect(() => { setSeen(Number(localStorage.getItem(key) || 0)); }, [key]);
  if (seen === null) return null;
  const items = (p.activity ?? []).filter((a: Any) => a.actor === "studio");
  if (items.length === 0) return null;
  const fresh = items.filter((a: Any) => new Date(a.created_at).getTime() > seen);
  return (
    <Section title={fresh.length ? `What's new (${fresh.length})` : "Recent updates"}>
      <ul className="space-y-2 text-sm">
        {(fresh.length ? fresh : items.slice(0, 5)).map((a: Any) => (
          <li key={a.id} className="flex items-center justify-between gap-3 rounded-md border bg-cream px-3 py-2">
            <span>{a.message}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(a.created_at)}</span>
          </li>
        ))}
      </ul>
      {fresh.length > 0 && (
        <div className="mt-3"><Button size="sm" variant="outline" onClick={() => { localStorage.setItem(key, String(Date.now())); setSeen(Date.now()); }}>Mark all as seen</Button></div>
      )}
    </Section>
  );
}

function FavFileGrid({ p, token, files, empty }: { p: Any; token: string | null; files: Any[]; empty?: string }) {
  const act = useAct(token);
  const [favOnly, setFavOnly] = useState(false);
  const favs: string[] = Array.isArray(p.client?.portal_prefs?.favourites) ? p.client.portal_prefs.favourites : [];
  if (files.length === 0) return <Empty>{empty}</Empty>;
  const shown = favOnly ? files.filter((f: Any) => favs.includes(f.id)) : [...files].sort((a: Any, b: Any) => Number(favs.includes(b.id)) - Number(favs.includes(a.id)));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Tap the heart to save favourites.</p>
        <Button size="sm" variant={favOnly ? "default" : "outline"} onClick={() => setFavOnly(!favOnly)}>
          <Heart className={`h-3.5 w-3.5 ${favOnly ? "" : "text-muted-foreground"}`} /> Favourites{favs.length ? ` (${favs.length})` : ""}
        </Button>
      </div>
      {shown.length === 0 ? <Empty>Nothing saved yet · tap the heart on any file.</Empty> : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {shown.map((f: Any) => {
            const isFav = favs.includes(f.id);
            return (
              <div key={f.id} className="relative overflow-hidden rounded-md border bg-card">
                <Preview f={f} />
                <button type="button" aria-label={isFav ? "Remove favourite" : "Save favourite"} onClick={() => act({ type: "favourite", id: f.id, on: !isFav })} className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 shadow-sm transition-transform hover:scale-110">
                  <Heart className={`h-3.5 w-3.5 ${isFav ? "fill-current" : ""}`} />
                  <Heart className={`h-4 w-4 ${isFav ? "fill-destructive text-destructive" : "text-muted-foreground"}`} />
                </button>
                <div className="flex items-center justify-between gap-2 p-2">
                  <div className="min-w-0"><p className="truncate text-sm">{f.title}</p><p className="text-xs text-muted-foreground">{f.uploaded_by === "client" ? "From you" : "From Nine3"} · {fmtDate(f.created_at)}</p></div>
                  {f.url && <a href={f.url} target="_blank" rel="noopener" className="text-muted-foreground hover:text-primary"><Download className="h-4 w-4" /></a>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function BookCall({ token, compact }: { token: string | null; compact?: boolean }) {
  const act = useAct(token);
  const [v, setV] = useState({ kind: "discovery", date: "", time: "", notes: "" });
  const [busy, setBusy] = useState(false);
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const ok = await act({ type: "bookCall", kind: v.kind, date: v.date, time: v.time || undefined, notes: v.notes || undefined }, "Call requested · we'll confirm within one working day.");
      if (ok) setV({ kind: "discovery", date: "", time: "", notes: "" });
      setBusy(false);
    }}>
      <div className="space-y-1.5"><Label>Type of call</Label>
        <select className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>
          <option value="discovery">Discovery call</option>
          <option value="review">Design review</option>
        </select>
      </div>
      <div className="space-y-1.5"><Label>Preferred date</Label><Input type="date" required value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></div>
      <div className="space-y-1.5"><Label>Preferred time</Label><Input type="time" value={v.time} onChange={(e) => setV({ ...v, time: e.target.value })} /></div>
      <div className="space-y-1.5 sm:col-span-2"><Label>Anything we should know?</Label><Textarea rows={3} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} placeholder="Optional" /></div>
      {!compact && <p className="text-xs text-muted-foreground sm:col-span-2">Pick a date and we'll confirm your slot by email within one working day.</p>}
      <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Sending…" : "Request call"}</Button></div>
    </form>
  );
}

const Q_SECTIONS: { title: string; hint?: string; fields: { key: string; label: string; short?: boolean }[] }[] = [
  { title: "About You", fields: [
    { key: "Name", label: "Name", short: true },
    { key: "Business Name", label: "Business name", short: true },
    { key: "Email", label: "Email", short: true },
    { key: "Phone", label: "Phone", short: true },
    { key: "Website", label: "Website", short: true },
    { key: "Social Media", label: "Social media", short: true },
  ] },
  { title: "About Your Business", fields: [
    { key: "What does your business do?", label: "What does your business do?" },
    { key: "What makes your business unique?", label: "What makes your business unique?" },
    { key: "Who is your ideal customer?", label: "Who is your ideal customer?" },
    { key: "What are your business goals?", label: "What are your business goals?" },
  ] },
  { title: "Branding", fields: [
    { key: "Describe your ideal style", label: "Describe your ideal style" },
    { key: "Three words you'd like your brand to communicate", label: "Three words you'd like your brand to communicate", short: true },
    { key: "Colours you love", label: "Colours you love", short: true },
    { key: "Colours you'd like to avoid", label: "Colours you'd like to avoid", short: true },
    { key: "Fonts you like", label: "Fonts you like", short: true },
    { key: "Fonts you dislike", label: "Fonts you dislike", short: true },
  ] },
  { title: "Inspiration", hint: "Share any logos, Pinterest boards, Instagram accounts, websites or competitors that catch your eye.", fields: [
    { key: "Inspiration", label: "Links and examples" },
  ] },
  { title: "Additional Information", fields: [
    { key: "Anything else we should know?", label: "Anything else you'd like to tell me?" },
  ] },
];

function QuestionnairePage({ p, token, onClose }: { p: Any; token: string | null; onClose: () => void }) {
  const act = useAct(token);
  const draftKey = `nine3-q-draft-${p.client?.id ?? "anon"}`;
  const [v, setV] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(draftKey) ?? "{}"); } catch { return {}; } });
  const [busy, setBusy] = useState(false);
  const total = Q_SECTIONS.reduce((s, x) => s + x.fields.length, 0);
  const filled = Q_SECTIONS.flatMap((s) => s.fields).filter((f) => (v[f.key] ?? "").trim().length > 0).length;
  const pct = Math.round((filled / total) * 100);

  useEffect(() => {
    const t = setTimeout(() => { if (Object.keys(v).length) { try { localStorage.setItem(draftKey, JSON.stringify(v)); } catch { /* private mode */ } } }, 700);
    return () => clearTimeout(t);
  }, [v, draftKey]);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background">
      <div className="mx-auto max-w-2xl px-5 pb-24 pt-10">
        <button type="button" onClick={onClose} className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-primary"><ArrowLeft className="h-4 w-4" /> Back to portal</button>
        <p className="eyebrow">Nine3 Designs</p>
        <h1 className="mt-2 font-heading text-4xl font-bold tracking-tight text-primary-deep md:text-5xl" style={{ fontFamily: "'League Spartan', sans-serif" }}>Project questionnaire</h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">Please fill in the below in as much detail as you can · it helps me get to know you and your brand. Your answers save automatically as you type.</p>
        <div className="mt-6 flex items-center gap-3">
          <Progress value={pct} className="h-1.5 flex-1" />
          <span className="text-xs font-medium text-muted-foreground">{filled}/{total}</span>
        </div>
        <form className="mt-10 space-y-10" onSubmit={async (e: Any) => {
          e.preventDefault(); setBusy(true);
          const ok = await act({ type: "questionnaire", answers: v }, "Questionnaire sent · thank you!");
          if (ok) onClose();
          setBusy(false);
        }}>
          {Q_SECTIONS.map((s) => (
            <section key={s.title}>
              <div className="mb-1 flex items-baseline gap-3"><span className="font-heading text-xl font-bold text-primary-deep" style={{ fontFamily: "'League Spartan', sans-serif" }}>{s.title}</span><span className="h-px flex-1 bg-border" /></div>
              {s.hint && <p className="mb-4 text-xs text-muted-foreground">{s.hint}</p>}
              <div className="grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2">
                {s.fields.map((f) => (
                  <div key={f.key} className={`space-y-1.5 ${f.short ? "" : "sm:col-span-2"}`}>
                    <Label className="text-[13px] font-medium">{f.label}</Label>
                    {f.short
                      ? <Input value={v[f.key] ?? ""} onChange={(e: Any) => setV({ ...v, [f.key]: e.target.value })} className="h-11 rounded-lg" />
                      : <Textarea rows={3} value={v[f.key] ?? ""} onChange={(e: Any) => setV({ ...v, [f.key]: e.target.value })} className="rounded-lg" />}
                  </div>
                ))}
              </div>
            </section>
          ))}
          <div className="flex items-center gap-3">
            <Button type="submit" size="lg" disabled={busy} className="rounded-full px-8">{busy ? "Sending…" : "Send questionnaire"}</Button>
            <Button type="button" variant="ghost" onClick={onClose}>Save and come back later</Button>
          </div>
          <p className="text-xs text-muted-foreground">Nothing is sent until you press Send · your answers are saved on this device as you type.</p>
        </form>
      </div>
    </div>
  );
}

function QuestionnaireCard({ p, token }: { p: Any; token: string | null }) {
  const done = (p.activity ?? []).some((a: Any) => /questionnaire/i.test(a.message ?? ""));
  const openQuestionnaire = () => {
    const url = `${window.location.origin}${window.location.pathname}?questionnaire=1`;
    const win = window.open(url, "_blank");
    if (!win) window.location.href = url;
  };
  return (
    <Section title="Brand questionnaire">
      {done ? (
        <div className="flex items-start gap-3 text-sm"><ClipboardList className="mt-0.5 h-4 w-4 text-success" /><p>Questionnaire received · thank you! We'll use it to shape your concepts.</p></div>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted-foreground">A few quick questions so we can nail your brief. Takes about ten minutes · your answers save as you type.</p>
          <Button size="sm" onClick={openQuestionnaire}><ClipboardList className="h-4 w-4" /> Fill it in</Button>
        </>
      )}
    </Section>
  );
}

const FAQS: { q: string; a: string }[] = [
  { q: "How do I approve a design?", a: "Open Proofs, review the design, then choose Approve or Request changes. If you'd like tweaks, tell us what to change and we'll get straight on it." },
  { q: "How do I send you files, photos or content?", a: "Use the upload box in Files. Brand assets, copy, photos · anything. It comes straight to us and we get notified." },
  { q: "How do downloads work?", a: "Every finished file is in your download centre with a download button. Tap the heart to save favourites so you can find them again quickly." },
  { q: "When are invoices issued?", a: "Invoices appear here as soon as they're issued, usually monthly. Paid and outstanding amounts are always visible." },
  { q: "Can I book a call?", a: "Yes · choose discovery call or design review, pick a date and we'll confirm by email within one working day." },
  { q: "Something looks wrong, or I need a hand", a: "Email natalie@nine3designs.co.uk and we'll sort it quickly." },
];

function HelpCentre() {
  return (
    <div className="space-y-2">
      {FAQS.map((f) => (
        <details key={f.q} className="group rounded-md border bg-card p-4">
          <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">{f.q}<ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" /></summary>
          <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
// sara-domain branding trigger
