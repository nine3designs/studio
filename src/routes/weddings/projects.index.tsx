import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, FormDialog, QuickForm } from "@/components/common";
import { useRows, useSave } from "@/lib/db";
import { fmtDate, invoiceTotals, money } from "@/lib/format";
import { countdown, daysTo, useWeddingData } from "@/lib/weddings";

export const Route = createFileRoute("/weddings/projects/")({
  head: () => ({ meta: [{ title: "Weddings · Nine3 Weddings Studio" }] }),
  component: Weddings,
});

const addFields = [
  { name: "names", label: "Couple names", required: true },
  { name: "email", label: "Email", type: "email" as const },
  { name: "wedding_date", label: "Wedding date", type: "date" as const },
  { name: "wedding_venue", label: "Venue" },
  { name: "wedding_package", label: "Package" },
  { name: "budget", label: "Agreed price", type: "number" as const },
];

function Weddings() {
  const { weddings, invoices } = useWeddingData();
  const projects = (useRows("projects", { select: "id" }).data ?? []) as { id: string }[];
  const saveClient = useSave("clients");
  const saveProject = useSave("projects");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  async function addWedding(v: Record<string, string>) {
    setSaving(true);
    try {
      const client = await saveClient.mutateAsync({
        name: v.names,
        email: v.email || null,
        brand: "weddings",
        portal_type: "standard",
        access_method: "link",
        portal_email: v.email || null,
      });
      await saveProject.mutateAsync({
        client_id: client.id,
        name: `${v.names} · Wedding`,
        kind: "wedding",
        status: "active",
        position: projects.length,
        wedding_date: v.wedding_date || null,
        wedding_venue: v.wedding_venue || null,
        wedding_package: v.wedding_package || null,
        budget: v.budget ? Number(v.budget) : null,
        quote_amount: v.budget ? Number(v.budget) : null,
      });
      toast.success("Wedding added");
      setOpen(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const sorted = weddings.slice().sort((a, b) => String(a.wedding_date ?? "9999").localeCompare(String(b.wedding_date ?? "9999")));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#D8B98A]">Couples</p>
          <h1 className="mt-2 font-serif text-3xl text-[#F1EDE4]">Weddings</h1>
          <p className="mt-2 text-sm text-[#F1EDE4]/65">Every wedding on the books, with its own quotes and invoices.</p>
        </div>
        <FormDialog
          open={open}
          onOpenChange={setOpen}
          title="New wedding"
          trigger={
            <Button className="rounded-full bg-[#D8B98A] text-[#1C3B40] hover:bg-[#E4C89F]">
              <Plus className="h-4 w-4" /> Add wedding
            </Button>
          }
        >
          <QuickForm fields={addFields} onSubmit={addWedding} submitLabel={saving ? "Saving…" : "Add wedding"} />
        </FormDialog>
      </div>

      {sorted.length === 0 ? (
        <Empty>No weddings yet · create one from an enquiry, or use “Add wedding”.</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((p) => {
            const mine = invoices.filter((i) => i.project_id === p.id || i.client_id === p.client_id);
            const billed = mine
              .filter((i) => !String(i.status).startsWith("quote"))
              .reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
            const paid = mine.filter((i) => i.status === "paid").reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
            const n = daysTo(p.wedding_date);
            return (
              <Link
                key={p.id}
                to="/weddings/projects/$id"
                params={{ id: p.id }}
                className="flex flex-col rounded-2xl border border-[#3B5C61] bg-white/[0.05] p-5 transition-colors hover:border-[#D8B98A]/50 hover:bg-white/[0.08]"
              >
                <p className="font-serif text-lg text-[#F1EDE4]">{p.clients?.name ?? p.name}</p>
                <p className="mt-0.5 text-xs text-[#F1EDE4]/60">{p.wedding_venue || p.wedding_package || p.clients?.email || "Venue to confirm"}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full border border-[#3B5C61] px-2.5 py-1 text-[#F1EDE4]/75">{p.wedding_date ? fmtDate(p.wedding_date) : "Date to confirm"}</span>
                  {n !== null && n >= 0 && <span className="rounded-full bg-[#8FD3A8]/15 px-2.5 py-1 font-semibold text-[#8FD3A8]">{countdown(p.wedding_date)}</span>}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#3B5C61] pt-3 text-center">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#F1EDE4]/45">Quoted</p>
                    <p className="mt-1 font-serif text-sm text-[#F1EDE4]">{money(p.quote_amount ?? p.budget ?? 0)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#F1EDE4]/45">Invoiced</p>
                    <p className="mt-1 font-serif text-sm text-[#F1EDE4]">{money(billed)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#F1EDE4]/45">Paid</p>
                    <p className="mt-1 font-serif text-sm text-[#8FD3A8]">{money(paid)}</p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
