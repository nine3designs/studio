import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useState } from "react";
import { ChevronDown, ChevronUp, Copy, GripVertical, LayoutTemplate, Pencil, Plus, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Empty, FormDialog, PageHeader, QuickForm, StatusBadge } from "@/components/common";
import { db, logActivity, useRemove, useRows, useSave } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { weddingOnlyIds } from "@/lib/weddings";

export const Route = createFileRoute("/_authenticated/projects/")({
  head: () => ({ meta: [{ title: "Projects · Nine3 Studio" }] }),
  component: Projects,
});

function Projects() {
  const qc = useQueryClient();
  const allProjects = useRows("projects", { select: "*, clients(name, brand), milestones(*)", order: "position", asc: true }).data ?? [];
  const allClients = useRows("clients", { order: "name", asc: true }).data ?? [];
  // Nine3 Weddings projects are kept in the weddings portal, out of the studio lists and totals
  const { clientIds: weddingClients, projectIds: weddingProjects } = weddingOnlyIds(allClients, allProjects);
  const projects = allProjects.filter((p) => !weddingProjects.has(p.id));
  const clients = allClients.filter((c) => !weddingClients.has(c.id));
  const templates = useRows("templates", { eq: ["kind", "project"], order: "name", asc: true }).data ?? [];
  const save = useSave("projects", "Project saved");
  const welcomeTpl = (useRows("templates", { eq: ["kind", "reference"], order: "name", asc: true }).data ?? []).find((t: Any) => t.name === "Welcome Guide");
  const saveMilestone = useSave("milestones");
  const remove = useRemove("projects");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [editing, setEditing] = useState<any | null>(null);
  const [fromTpl, setFromTpl] = useState<{ name: string; client_id: string; due_date: string; template_id: string } | null>(null);
  const [filter, setFilter] = useState("active");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [orderIds, setOrderIds] = useState<string[] | null>(null);

  const fields = [
    { name: "name", label: "Project name", required: true },
    { name: "client_id", label: "Client", type: "select" as const, options: clients.map((c) => ({ value: c.id, label: c.name })) },
    { name: "description", label: "Description", type: "textarea" as const },
    { name: "status", label: "Status", type: "select" as const, required: true, options: ["active", "on_hold", "completed"].map((s) => ({ value: s, label: s.replace("_", " ") })) },
    { name: "start_date", label: "Start date", type: "date" as const },
    { name: "due_date", label: "Due date", type: "date" as const },
    { name: "budget", label: "Budget (£)", type: "number" as const },
  ];
  // Order is a saved `position` per project: drag a card (or use the arrows on
  // touch) and every position is rewritten so the order sticks across reloads.
  const sorted = [...projects].sort((a: Any, b: Any) => Number(a.position ?? 0) - Number(b.position ?? 0));
  const ordered = orderIds
    ? (orderIds.map((id) => sorted.find((p: Any) => p.id === id)).filter(Boolean) as Any[])
    : sorted;
  const shown = ordered.filter((p: Any) => filter === "all" || p.status === filter);

  async function persistOrder(list: Any[]) {
    setOrderIds(list.map((p: Any) => p.id));
    await Promise.all(list.map((p: Any, i: number) => db.from("projects").update({ position: i }).eq("id", p.id)));
    qc.invalidateQueries({ queryKey: ["projects"] });
  }

  function moveProject(from: number, to: number) {
    const list = [...ordered];
    if (to < 0 || to >= list.length || from === to) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    persistOrder(list);
  }

  function dropOn(targetId: string) {
    const from = dragId ? ordered.findIndex((p: Any) => p.id === dragId) : -1;
    const to = ordered.findIndex((p: Any) => p.id === targetId);
    setDragId(null);
    setOverId(null);
    if (from < 0 || to < 0 || from === to) return;
    moveProject(from, to);
  }

  async function createFromTemplate(v: typeof fromTpl) {
    if (!v?.template_id || !v.name) return;
    const t = templates.find((x) => x.id === v.template_id);
    if (!t) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const proj = await save.mutateAsync({ name: v.name, client_id: v.client_id || null, description: t.description ?? null, status: "active", due_date: v.due_date || null, position: projects.length });
    const items = (t.items ?? []) as string[];
    await Promise.all(items.map((title, i) => saveMilestone.mutateAsync({ project_id: proj.id, title, position: i })));
    if (proj.client_id) await logActivity(proj.client_id, `Project created from template: ${v.name}`);
    await maybeWelcome(proj.client_id);
    setFromTpl(null);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function maybeWelcome(clientId: string | null | undefined) {
    if (!clientId || !welcomeTpl) return;
    const { error } = await db.from("proposals").insert({ kind: "reference", title: "Welcome Guide", client_id: clientId, body: welcomeTpl.body ?? "", items: [], status: "sent" });
    if (error) console.error(error.message);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function duplicate(p: any) {
    const proj = await save.mutateAsync({ name: `${p.name} (copy)`, client_id: p.client_id, description: p.description, status: "active", start_date: null, due_date: null, budget: p.budget, position: projects.length });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ms = [...(p.milestones ?? [])].sort((a: any, b: any) => a.position - b.position);
    await Promise.all(ms.map((m: any, i: number) => saveMilestone.mutateAsync({ project_id: proj.id, title: m.title, due_date: m.due_date, position: i })));
    toast.success("Project duplicated");
  }

  return (
    <div>
      <PageHeader eyebrow="Work" title="Projects" action={
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setFromTpl({ name: "", client_id: "", due_date: "", template_id: templates[0]?.id ?? "" })}><LayoutTemplate className="h-4 w-4" /> New from template</Button>
          <Button onClick={() => setEditing({ status: "active" })}><Plus className="h-4 w-4" /> New project</Button>
        </div>
      } />
      <div className="mb-4 flex gap-2">
        {["active", "on_hold", "completed", "all"].map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)} className="capitalize">{f.replace("_", " ")}</Button>
        ))}
      </div>
      <FormDialog title={editing?.id ? "Edit project" : "New project"} open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && <QuickForm fields={fields} initial={editing} onSubmit={async (v) => {
          const { clients: _c, milestones: _m, ...row } = v;
          if (!(row as Any).id) (row as Any).position = projects.length;
          await save.mutateAsync(row); await maybeWelcome((row as Any).client_id ?? null); setEditing(null);
        }} />}
      </FormDialog>
      <FormDialog title="New project from template" open={!!fromTpl} onOpenChange={(o) => !o && setFromTpl(null)}>
        {fromTpl && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); createFromTemplate(fromTpl); }}>
            <div className="space-y-1.5"><Label>Template</Label>
              <select required className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={fromTpl.template_id} onChange={(e) => setFromTpl({ ...fromTpl, template_id: e.target.value })}>
                <option value="">Choose a project template…</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.items?.length ? ` (${t.items.length} milestones)` : ""}</option>)}
              </select>
              {templates.length === 0 && <p className="text-xs text-muted-foreground">No project templates yet · create one under Templates first.</p>}
            </div>
            <div className="space-y-1.5"><Label>Project name</Label><Input required value={fromTpl.name} onChange={(e) => setFromTpl({ ...fromTpl, name: e.target.value })} placeholder="e.g. OSG Home Solutions · Brand refresh" /></div>
            <div className="space-y-1.5"><Label>Client</Label><select className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={fromTpl.client_id} onChange={(e) => setFromTpl({ ...fromTpl, client_id: e.target.value })}><option value="">·</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="space-y-1.5"><Label>Due date</Label><Input type="date" value={fromTpl.due_date} onChange={(e) => setFromTpl({ ...fromTpl, due_date: e.target.value })} /></div>
            <Button type="submit" className="w-full">Create project</Button>
          </form>
        )}
      </FormDialog>
      {shown.length === 0 ? <Empty>No projects here.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {shown.map((p, i) => (
            <ProjectCard
              key={p.id}
              p={p}
              isDragging={dragId === p.id}
              isOver={overId === p.id && dragId !== p.id}
              onDragStart={() => setDragId(p.id)}
              onDragEnter={() => setOverId(p.id)}
              onDragEnd={() => { setDragId(null); setOverId(null); }}
              onDrop={() => dropOn(p.id)}
              onMoveUp={() => moveProject(ordered.findIndex((x: Any) => x.id === p.id), ordered.findIndex((x: Any) => x.id === p.id) - 1)}
              onMoveDown={() => moveProject(ordered.findIndex((x: Any) => x.id === p.id), ordered.findIndex((x: Any) => x.id === p.id) + 1)}
              onEdit={() => setEditing(p)}
              onDelete={() => confirm("Delete project?") && remove.mutate(p.id)}
              onDuplicate={() => duplicate(p)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ProjectCard({
  p,
  isDragging,
  isOver,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onDrop,
  onMoveUp,
  onMoveDown,
  onEdit,
  onDelete,
  onDuplicate,
}: {
  p: any;
  isDragging: boolean;
  isOver: boolean;
  onDragStart: () => void;
  onDragEnter: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
}) {
  const price = Number(p.quote_amount ?? p.budget ?? 0);
  const hourly = Number(p.hourly_rate ?? 0);
  const msCount = (p.milestones ?? []).length;
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); onDragEnter(); }}
      onDrop={(e) => { e.preventDefault(); onDrop(); }}
      className={`n3-light group relative flex flex-col rounded-2xl border border-[#174B50]/15 bg-[#E9F1F2] px-4 py-3.5 shadow-[0_10px_26px_rgba(0,0,0,0.16)] transition-transform hover:-translate-y-0.5 ${isOver ? "ring-2 ring-[#174B50]/40" : ""} ${isDragging ? "opacity-45" : ""}`}
    >
      <Link to="/projects/$id" params={{ id: p.id }} aria-label={`Open ${p.name}`} className="absolute inset-0 z-0 rounded-2xl" />
      <h3 className="relative z-10 truncate text-lg font-semibold leading-tight text-[#174B50]">{p.name}</h3>
      <dl className="relative z-10 mt-2 space-y-1 text-sm leading-6">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#272B2B]/55">Client</dt>
          <dd className="min-w-0 truncate font-semibold text-[#272B2B]">{p.clients?.name ?? "Internal"}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#272B2B]/55">Status</dt>
          <dd className="font-semibold capitalize text-[#272B2B]">{String(p.status ?? "active").replace("_", " ")}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#272B2B]/55">Due</dt>
          <dd className="font-semibold text-[#272B2B]">{p.due_date ? fmtDate(p.due_date) : "—"}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#272B2B]/55">Price</dt>
          <dd className={`font-heading text-base font-bold tabular-nums ${price || hourly ? "text-[#174B50]" : "text-[#272B2B]/45"}`}>{price ? money(price) : hourly ? `£${hourly}/hr` : "No quote yet"}</dd>
        </div>
      </dl>
      <div className="relative z-10 mt-2.5 flex items-center gap-1 border-t border-[#174B50]/12 pt-2 text-[#272B2B]/45 opacity-0 transition-opacity group-hover:opacity-100">
        <button type="button" title="Drag to reorder" draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; onDragStart(); }} onDragEnd={onDragEnd} className="hidden cursor-grab hover:text-[#174B50] md:block"><GripVertical className="h-4 w-4" /></button>
        <button type="button" title="Move up" onClick={onMoveUp} className="hover:text-[#174B50] md:hidden"><ChevronUp className="h-4 w-4" /></button>
        <button type="button" title="Move down" onClick={onMoveDown} className="hover:text-[#174B50] md:hidden"><ChevronDown className="h-4 w-4" /></button>
        <span className="ml-auto text-[11px] font-semibold">{msCount ? `${msCount} milestone${msCount === 1 ? "" : "s"}` : ""}</span>
        <button type="button" title="Duplicate project" onClick={onDuplicate} className="hover:text-[#174B50]"><Copy className="h-4 w-4" /></button>
        <button type="button" title="Edit project" onClick={onEdit} className="hover:text-[#174B50]"><Pencil className="h-4 w-4" /></button>
        <button type="button" title="Delete project" onClick={onDelete} className="hover:text-[#A8413A]"><Trash2 className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
