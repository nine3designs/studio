import { useRows } from "@/lib/db";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/** Nine3 Weddings lives in its own portal · clients are tagged with this brand. */
export const WEDDING_BRAND = "weddings";

export const ENQUIRY_STAGES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Replied" },
  { value: "quoted", label: "Quoted" },
  { value: "won", label: "Booked" },
  { value: "lost", label: "Not going ahead" },
];

export const stageTone: Record<string, string> = {
  new: "bg-[#D8B98A]/20 text-[#D8B98A]",
  contacted: "bg-[#B5C3C3]/20 text-[#B5C3C3]",
  quoted: "bg-[#EDE7DA]/15 text-[#EDE7DA]",
  won: "bg-[#8FD3A8]/20 text-[#8FD3A8]",
  lost: "bg-white/10 text-[#F1EDE4]/45",
};

export type Enquiry = {
  id: string;
  created_at: string;
  source: string;
  names: string;
  email: string;
  wedding_date?: string | null;
  interest?: string | null;
  message?: string | null;
  selections?: { product: string; design?: string; price?: number }[] | null;
  estimated_total?: number | null;
  status: string;
  client_id?: string | null;
  project_id?: string | null;
};

/** Clients, weddings and invoices that belong to Nine3 Weddings (and nothing from the main studio). */
export function useWeddingData() {
  const clients = (useRows("clients", { eq: ["brand", WEDDING_BRAND], order: "name", asc: true }).data ?? []) as Any[];
  const projects = (useRows("projects", { select: "*, clients(name, email, brand)" }).data ?? []) as Any[];
  const invoices = (useRows("invoices", { select: "*, clients(name, brand)" }).data ?? []) as Any[];
  const clientIds = new Set<string>(clients.map((c) => c.id));
  const weddings = projects.filter((p) => p.kind === "wedding" || clientIds.has(p.client_id));
  const projectIds = new Set<string>(weddings.map((p) => p.id));
  const weddingInvoices = invoices.filter((i) => projectIds.has(i.project_id) || clientIds.has(i.client_id));
  return { clients, weddings, invoices: weddingInvoices as Any[], clientIds, projectIds };
}

/** Ids the main Nine3 Studio leaves out of its lists and totals. */
export function weddingOnlyIds(clients: Any[] = [], projects: Any[] = []) {
  const clientIds = new Set<string>(clients.filter((c) => c?.brand === WEDDING_BRAND).map((c) => c.id));
  const projectIds = new Set<string>(
    projects.filter((p) => p?.kind === "wedding" || clientIds.has(p?.client_id)).map((p) => p.id),
  );
  return { clientIds, projectIds };
}

export function daysTo(date?: string | null) {
  if (!date) return null;
  const d = new Date(`${date}T00:00:00`);
  if (isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export function countdown(date?: string | null) {
  const n = daysTo(date);
  if (n === null) return "";
  if (n === 0) return "Today";
  if (n < 0) return `${Math.abs(n)} day${Math.abs(n) === 1 ? "" : "s"} ago`;
  if (n < 14) return `${n} day${n === 1 ? "" : "s"} to go`;
  if (n < 60) return `${Math.round(n / 7)} weeks to go`;
  return `${Math.round(n / 30)} months to go`;
}

export function toISODate(text?: string | null) {
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const d = new Date(text);
  if (isNaN(d.getTime())) return null;
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Wedding paperwork keeps its own numbering so it never mixes with studio invoices. */
export function nextWeddingNumber(rows: { number?: string | null }[], kind: "invoice" | "quote" = "invoice") {
  const year = new Date().getFullYear();
  const prefix = kind === "quote" ? `N3W-Q-${year}-` : `N3W-${year}-`;
  const highest = rows
    .map((r) => String(r.number ?? ""))
    .filter((n) => n.startsWith(prefix))
    .map((n) => Number(n.slice(prefix.length)))
    .filter((n) => Number.isFinite(n))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}
