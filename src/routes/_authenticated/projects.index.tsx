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

export const Route = createFileRoute("/_authenticated/projects/")({
  head: () => ({ meta: [{ title: "Projects · Nine3 Studio" }] }),
  component: Projects,
});

function Projects() {
  const qc = useQueryClient();
  const projects = useRows("projects", { select: "*, clients(name), milestones(*)", order: "position", asc: true }).data ?? [];
  const clients = useRows("clients", { order: "name", asc: true }).data ?? [];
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
        <div className="grid gap-4 lg:grid-cols-2">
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
  const saveM = useSave("milestones");
  const removeM = useRemove("milestones");
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ms = [...(p.milestones ?? [])].sort((a: any, b: any) => a.position - b.position);
  const pct = ms.length ? Math.round((ms.filter((m) => m.done).length / ms.length) * 100) : 0;

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); onDragEnter(); }}
      onDrop={(e) => { e.preventDefault(); onDrop(); }}
      className={`rounded-md border bg-card p-5 transition-colors ${isOver ? "border-primary/60 bg-primary/5" : ""} ${isDragging ? "opacity-45" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <span className="mt-1 flex flex-col items-center gap-0.5">
            <button
              type="button"
              title="Drag to reorder"
              draggable
              onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; onDragStart(); }}
              onDragEnd={onDragEnd}
              className="hidden cursor-grab text-muted-foreground hover:text-primary md:block"
            >
              <GripVertical className="h-4 w-4" />
            </button>
            <button type="button" title="Move up" onClick={onMoveUp} className="text-muted-foreground hover:text-primary md:hidden"><ChevronUp className="h-4 w-4" /></button>
            <button type="button" title="Move down" onClick={onMoveDown} className="text-muted-foreground hover:text-primary md:hidden"><ChevronDown className="h-4 w-4" /></button>
          </span>
          <div className="min-w-0">
          <p className="eyebrow">{p.clients?.name ?? "Internal"}</p>
          <h3 className="mt-1 text-lg font-medium text-primary-deep">
            <Link to="/projects/$id" params={{ id: p.id }} className="underline-offset-4 hover:underline">{p.name}</Link>
          </h3>
          <p className="text-xs text-muted-foreground">Due {fmtDate(p.due_date)}{p.budget ? ` · ${money(p.budget)}` : ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-2"><StatusBadge status={p.status} />
          <Link to="/projects/$id" params={{ id: p.id }} className="rounded-full border border-white/12 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground hover:text-primary">Open</Link>
          <button title="Duplicate project" onClick={onDuplicate} className="text-muted-foreground hover:text-primary"><Copy className="h-4 w-4" /></button>
          <button onClick={onEdit} className="text-muted-foreground hover:text-primary"><Pencil className="h-4 w-4" /></button>
          <button onClick={onDelete} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>
      {p.description && <p className="mt-3 text-sm text-muted-foreground">{p.description}</p>}
      <div className="mt-4 flex items-center gap-3"><Progress value={pct} className="h-1.5" /><span className="text-xs text-muted-foreground">{pct}%</span></div>
      <ul className="mt-3 space-y-1.5">
        {ms.map((m) => (
          <li key={m.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-primary" checked={m.done} onChange={(e) => saveM.mutate({ id: m.id, done: e.target.checked })} />
            <span className={m.done ? "text-muted-foreground line-through" : ""}>{m.title}</span>
            <span className="ml-auto text-xs text-muted-foreground">{m.due_date ? fmtDate(m.due_date) : ""}</span>
            <button onClick={() => removeM.mutate(m.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
          </li>
        ))}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!title) return; saveM.mutate({ project_id: p.id, title, due_date: due || null, position: ms.length }); setTitle(""); setDue(""); }}>
        <Input placeholder="Add milestone" value={title} onChange={(e) => setTitle(e.target.value)} className="h-8" />
        <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="h-8 w-40" />
        <Button size="sm" type="submit">Add</Button>
      </form>
    </div>
  );
}

