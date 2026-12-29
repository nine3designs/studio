import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, CalendarClock, Check, CheckCircle2, Clock3, Columns3, List, Plus, Trash2 } from "lucide-react";
import { Empty, FormDialog, IconStat, PageHeader, QuickForm } from "@/components/common";
import { useRemove, useRows, useSave } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { weddingOnlyIds } from "@/lib/weddings";

export const Route = createFileRoute("/_authenticated/tasks")({
  head: () => ({ meta: [{ title: "Tasks · Nine3 Studio" }] }),
  component: Tasks,
});

const columns = [
  { key: "todo", label: "To do" },
  { key: "in_progress", label: "In progress" },
  { key: "done", label: "Done" },
];

const AMBER = "#E8B25C";
const MIST = "#B7C2C4";
const PORCELAIN = "#DCE9E5";
const GREEN = "#7AD3A5";

const pillBase = "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition";

function Tasks() {
  const allTasks = useRows("tasks", { select: "*, projects(name), clients(name)", order: "due_date", asc: true }).data ?? [];
  const allProjects = useRows("projects").data ?? [];
  const allClients = useRows("clients", { order: "name", asc: true }).data ?? [];
  // Wedding tasks live in the weddings portal only
  const { clientIds: weddingClients, projectIds: weddingProjects } = weddingOnlyIds(allClients, allProjects);
  const tasks = allTasks.filter((t) => !weddingClients.has(t.client_id) && !weddingProjects.has(t.project_id));
  const projects = allProjects.filter((p) => !weddingProjects.has(p.id));
  const clients = allClients.filter((c) => !weddingClients.has(c.id));
  const save = useSave("tasks");
  const remove = useRemove("tasks");
  const [view, setView] = useState<"list" | "board">("list");
  const [open, setOpen] = useState(false);
  const [urgentOpen, setUrgentOpen] = useState(false);

  const fields = [
    { name: "title", label: "Task", required: true },
    { name: "project_id", label: "Project", type: "select" as const, options: projects.map((p) => ({ value: p.id, label: p.name })) },
    { name: "client_id", label: "Client", type: "select" as const, options: clients.map((c) => ({ value: c.id, label: c.name })) },
    { name: "priority", label: "Priority", type: "select" as const, required: true, options: ["low", "normal", "high"].map((s) => ({ value: s, label: s })) },
    { name: "due_date", label: "Due date", type: "date" as const },
    { name: "notes", label: "Notes", type: "textarea" as const },
  ];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const isDone = (t: any) => t.status === "done";
  const openTasks = tasks.filter((t) => !isDone(t));
  const urgent = openTasks.filter((t) => t.priority === "high");
  const weekAhead = new Date();
  weekAhead.setDate(weekAhead.getDate() + 7);
  const dueThisWeek = openTasks.filter((t) => t.due_date && new Date(t.due_date) <= weekAhead);
  const completed = tasks.filter(isDone);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Row = ({ t }: { t: any }) => {
    const done = isDone(t);
    return (
      <div className="group flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-4 py-3 transition-colors hover:border-white/15 hover:bg-white/[0.07]">
        <button
          type="button"
          aria-label={done ? "Mark as to do" : "Mark as done"}
          onClick={() => save.mutate({ id: t.id, status: done ? "todo" : "done" })}
          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
          style={done ? { background: MIST, borderColor: MIST } : { borderColor: "rgba(183,194,196,0.45)" }}
        >
          {done && <Check className="h-3 w-3" style={{ color: "#123E42" }} strokeWidth={3} />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`text-sm font-semibold ${done ? "text-[#F5F1E8]/58 line-through" : "text-[#F5F1E8]"}`}>{t.title}</p>
            {t.priority === "high" && !done && (
              <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide" style={{ background: `${AMBER}22`, color: AMBER }}>Urgent</span>
            )}
          </div>
          {t.notes && <p className="mt-1 line-clamp-2 text-xs text-[#F5F1E8]/62">{t.notes}</p>}
          {t.projects?.name && (
            <p className="mt-1.5 flex min-w-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-[#F5F1E8]/72">
              <span className="truncate">{t.projects.name}</span>
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#F5F1E8]/58">
            {t.clients?.name && (
              <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 font-medium text-[#F5F1E8]/60">{t.clients.name}</span>
            )}
            {t.due_date && <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" /> {fmtDate(t.due_date)}</span>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <select
            className="h-7 rounded-lg border-0 bg-transparent px-1 text-[11px] text-[#F5F1E8]/58 opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100"
            value={t.status}
            onChange={(e) => save.mutate({ id: t.id, status: e.target.value })}
          >
            {columns.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          <button onClick={() => remove.mutate(t.id)} className="rounded-lg p-1.5 text-[#F5F1E8]/50 opacity-0 transition hover:bg-white/10 hover:text-[#F2907F] group-hover:opacity-100">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const urgentForm = (
    <FormDialog title="Urgent task" open={urgentOpen} onOpenChange={setUrgentOpen} trigger={
      <button type="button" className={`${pillBase} border`} style={{ background: AMBER, borderColor: AMBER, color: "#2A2113" }}>
        <AlertTriangle className="h-4 w-4" /> Urgent task
      </button>
    }>
      <QuickForm fields={fields} initial={{ priority: "high" }} onSubmit={async (v) => { await save.mutateAsync({ ...v, priority: "high" }); setUrgentOpen(false); }} />
    </FormDialog>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Work"
        title="Task List"
        subtitle="Everything that needs your attention · tick it off, set a deadline, keep the studio moving."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setView(view === "list" ? "board" : "list")}
              className={`${pillBase} border border-white/12 bg-white/[0.07] text-[#F5F1E8]/80 hover:bg-white/[0.12] hover:text-[#F5F1E8]`}
            >
              {view === "list" ? <><Columns3 className="h-4 w-4" /> Board view</> : <><List className="h-4 w-4" /> List view</>}
            </button>
            <FormDialog title="New task" open={open} onOpenChange={setOpen} trigger={
              <button type="button" className={`${pillBase}`} style={{ background: "#F5F1E8", color: "#123E42" }}>
                <Plus className="h-4 w-4" /> New task
              </button>
            }>
              <QuickForm fields={fields} initial={{ priority: "normal" }} onSubmit={async (v) => { await save.mutateAsync(v); setOpen(false); }} />
            </FormDialog>
            {urgentForm}
          </div>
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <IconStat label="Urgent" value={urgent.length} icon={AlertTriangle} tint={AMBER} hint="High priority" />
        <IconStat label="Outstanding" value={openTasks.length} icon={Clock3} tint={MIST} hint="Still to do" />
        <IconStat label="Due this week" value={dueThisWeek.length} icon={CalendarClock} tint={PORCELAIN} hint="Next 7 days" />
        <IconStat label="Completed" value={completed.length} icon={CheckCircle2} tint={GREEN} hint="All time" />
      </div>

      {tasks.length === 0 ? <Empty>No tasks yet · add your first one.</Empty> : view === "board" ? (
        <div className="grid gap-4 md:grid-cols-3">
          {columns.map((c) => {
            const set = tasks.filter((t) => t.status === c.key);
            return (
              <div key={c.key} className="rounded-2xl border border-white/10 bg-white/[0.045] p-4 backdrop-blur">
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B7C2C4]">{c.label}</p>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-[#F5F1E8]/70">{set.length}</span>
                </div>
                <div className="space-y-2">{set.map((t) => <Row key={t.id} t={t} />)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          <section className="rounded-2xl border border-white/10 bg-white/[0.045] p-5 backdrop-blur">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B7C2C4]">Assigned to you</p>
                <p className="mt-1 text-xs text-[#F5F1E8]/62">Tick a task to mark it complete.</p>
              </div>
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-[#F5F1E8]/70">{openTasks.length}</span>
            </div>
            {openTasks.length === 0
              ? <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-[#F5F1E8]/65">All clear · nothing open.</div>
              : <div className="space-y-2">{openTasks.map((t) => <Row key={t.id} t={t} />)}</div>}
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/[0.045] p-5 backdrop-blur">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B7C2C4]">Urgent tasks</p>
              <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `${AMBER}1f`, color: AMBER }}>{urgent.length}</span>
            </div>
            {urgent.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 px-6 py-14 text-center">
                <CheckCircle2 className="h-8 w-8" style={{ color: GREEN }} />
                <p className="mt-3 text-sm font-semibold text-[#F5F1E8]">Nothing urgent · good news.</p>
                <p className="mt-1 text-xs text-[#F5F1E8]/62">Flag a task as urgent and it lands here.</p>
              </div>
            ) : <div className="space-y-2">{urgent.map((t) => <Row key={t.id} t={t} />)}</div>}
          </section>
        </div>
      )}
    </div>
  );
}
