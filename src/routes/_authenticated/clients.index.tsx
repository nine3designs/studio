import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowUpRight, Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Empty, FormDialog, PageHeader, QuickForm, StatusBadge } from "@/components/common";
import { useRows, useSave } from "@/lib/db";
import { deleteClientCompletely } from "@/lib/deleteClient";
import { portalLinkFor } from "@/lib/format";
import { weddingOnlyIds } from "@/lib/weddings";

export const Route = createFileRoute("/_authenticated/clients/")({
  head: () => ({ meta: [{ title: "Clients · Nine3 Studio" }] }),
  component: Clients,
});

const clientFields = [
  { name: "name", label: "Client name", required: true },
  { name: "company", label: "Company / club" },
  { name: "email", label: "Email", type: "email" as const },
  { name: "phone", label: "Phone" },
  { name: "portal_type", label: "Portal layout", type: "select" as const, required: true, options: [{ value: "standard", label: "Standard client" }, { value: "pm", label: "Project management" }, { value: "sports", label: "Weekly sports graphics" }] },
  { name: "access_method", label: "Portal access", type: "select" as const, required: true, options: [{ value: "link", label: "Secure unique link" }, { value: "email", label: "Email sign-in" }] },
];

function initials(name?: string) {
  if (!name) return "·";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

const chipCls =
  "inline-flex items-center rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-[#F5F1E8]/65";

function Clients() {
  const all = useRows("clients", { order: "name", asc: true }).data ?? [];
  // Nine3 Weddings couples live in their own portal, not in the studio client list
  const { clientIds: weddingClients } = weddingOnlyIds(all, []);
  const clients = all.filter((c) => !weddingClients.has(c.id));
  const save = useSave("clients", "Client added");
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("active");
  const [busyId, setBusyId] = useState<string | null>(null);
  const qc = useQueryClient();
  const shown = clients.filter((c) => filter === "all" ? true : c.status === filter);
  const navigate = useNavigate();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function del(c: any) {
    if (!confirm(`Delete ${c.name}? This removes their portal, projects, quotes, invoices, contracts and files. It can't be undone.`)) return;
    setBusyId(c.id);
    try {
      await deleteClientCompletely(c.id);
      qc.invalidateQueries();
      toast.success(`${c.name} deleted`);
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusyId(null);
  }

  return (
    <div>
      <PageHeader eyebrow="Directory" title="Clients" subtitle={`${clients.length} client${clients.length === 1 ? "" : "s"} · every portal, link and access method in one place`} action={
        <FormDialog open={open} onOpenChange={setOpen} title="New client" trigger={<Button><Plus className="h-4 w-4" /> Add client</Button>}>
          <QuickForm fields={clientFields} initial={{ portal_type: "standard", access_method: "link" }} onSubmit={async (v) => {
            const row = await save.mutateAsync({ ...v, portal_email: v["email"] });
            setOpen(false);
            navigate({ to: "/clients/$id", params: { id: row.id } });
          }} />
        </FormDialog>
      } />
      {clients.length === 0 ? <Empty>No clients yet · add your first one.</Empty>
      : (<div>
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="zd-tabs inline-flex rounded-full border border-white/10 bg-white/[0.05] p-1">
            {[["active", "Active"], ["archived", "Archived"], ["all", "All"]].map(([v, l]) => (
              <button key={v as string} type="button" onClick={() => setFilter(v as string)} className={`zd-tab rounded-full px-4 py-1.5 text-xs font-semibold transition ${filter === v ? "bg-[#B7C2C4]/20 text-[#F5F1E8] shadow-sm" : "text-[#F5F1E8]/70 hover:text-[#F5F1E8]"}`}>{l}</button>
            ))}
          </div>
          <span className="text-xs font-medium text-[#F5F1E8]/62">{shown.length} shown</span>
        </div>
        {shown.length === 0 ? <Empty>Nothing in this view.</Empty> : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((c) => (
              <div key={c.id} className="group relative flex flex-col rounded-2xl border border-white/10 bg-white/[0.055] p-5 backdrop-blur transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.09]">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#B7C2C4]/15 text-xs font-bold tracking-wide text-[#DCE9E5]">{initials(c.name)}</span>
                  <div className="min-w-0 flex-1">
                    <Link to="/clients/$id" params={{ id: c.id }} className="block truncate font-heading text-[15px] font-semibold text-[#F5F1E8] underline-offset-4 hover:underline">
                      {c.name}
                    </Link>
                    <p className="truncate text-xs text-[#F5F1E8]/65">{c.company || c.email || "No company set"}</p>
                  </div>
                  <Link to="/clients/$id" params={{ id: c.id }} aria-label={`Open ${c.name}`} className="shrink-0 rounded-lg p-1 text-[#F5F1E8]/50 transition group-hover:text-[#B7C2C4]">
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  <span className={chipCls}>{c.portal_type === "sports" ? "Sports weekly" : "Standard portal"}</span>
                  <span className={chipCls}>{c.access_method === "link" ? "Secure link" : "Email sign-in"}</span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
                  <StatusBadge status={c.status} />
                  <Button size="sm" variant="ghost" className="h-8 gap-1.5 text-[11px] text-[#F5F1E8]/60 hover:bg-white/10 hover:text-[#F5F1E8]" onClick={() => {
                    navigator.clipboard.writeText(c.access_method === "link" ? portalLinkFor(c) : `${window.location.origin}/portal`);
                    toast.success("Portal link copied");
                  }}><Copy className="h-3.5 w-3.5" /> Copy link</Button>
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    aria-label={`Delete ${c.name}`}
                    title="Delete client"
                    className="rounded-lg p-1.5 text-[#F5F1E8]/35 transition hover:bg-[#E58A7B]/15 hover:text-[#E58A7B] disabled:opacity-40"
                    onClick={() => del(c)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>)}
    </div>
  );
}
