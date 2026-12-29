import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, Heart, Mail, Receipt } from "lucide-react";
import { Empty, IconStat } from "@/components/common";
import { useRows } from "@/lib/db";
import { effectiveStatus, fmtDate, invoiceTotals, money } from "@/lib/format";
import { countdown, daysTo, ENQUIRY_STAGES, stageTone, useWeddingData, type Enquiry } from "@/lib/weddings";

export const Route = createFileRoute("/weddings/")({
  head: () => ({ meta: [{ title: "Weddings · Nine3 Weddings Studio" }] }),
  component: WeddingsOverview,
});

const GOLD = "#D8B98A";
const MIST = "#B5C3C3";
const GREEN = "#8FD3A8";

function WeddingsOverview() {
  const { weddings, invoices } = useWeddingData();
  const enquiries = (useRows<Enquiry>("enquiries", { order: "created_at" }).data ?? []) as Enquiry[];

  const fresh = enquiries.filter((e) => e.status === "new");
  const upcoming = weddings
    .filter((p) => p.wedding_date && (daysTo(p.wedding_date) ?? 0) >= 0 && p.status !== "completed")
    .sort((a, b) => String(a.wedding_date).localeCompare(String(b.wedding_date)));
  const next = upcoming[0];
  // Everything still in the studio, dates first, so after-the-day work stays in view too
  const onBooks = weddings
    .filter((p) => p.status !== "completed")
    .sort((a, b) => String(a.wedding_date ?? "9999").localeCompare(String(b.wedding_date ?? "9999")));
  const total = (pred: (s: string) => boolean) =>
    invoices.filter((i) => !effectiveStatus(i).startsWith("quote") && pred(effectiveStatus(i))).reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const outstanding = invoices.filter((i) => ["sent", "overdue"].includes(effectiveStatus(i))).reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const paid = total((s) => s === "paid");

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#D8B98A]">Overview</p>
        <h1 className="mt-2 font-serif text-3xl text-[#F1EDE4] sm:text-4xl">Weddings</h1>
        <p className="mt-2 max-w-2xl text-sm text-[#F1EDE4]/65">
          Enquiries, couples and invoices for Nine3 Weddings. Kept apart from the main Nine3 Studio so the numbers never mix.
        </p>
      </div>

      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <IconStat label="New enquiries" value={fresh.length} icon={Mail} tint={GOLD} hint={fresh.length ? "Waiting on a reply" : "Inbox clear"} />
        <IconStat label="Weddings booked" value={weddings.length} icon={Heart} tint={MIST} hint={`${upcoming.length} still to come`} />
        <IconStat
          label="Next wedding"
          value={next ? fmtDate(next.wedding_date).replace(/\s\d{4}$/, "") : "·"}
          icon={CalendarDays}
          tint={GREEN}
          hint={next ? `${next.clients?.name ?? String(next.name ?? "").split(" · ")[0]} · ${countdown(next.wedding_date)}` : "Nothing in the diary"}
        />
        <IconStat label="Outstanding" value={money(outstanding)} icon={Receipt} tint={GOLD} hint={`${money(paid)} paid to date`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-xl text-[#F1EDE4]">On the books</h2>
            <Link to="/weddings/projects" className="text-xs font-semibold text-[#D8B98A] underline-offset-4 hover:underline">All weddings</Link>
          </div>
          {onBooks.length === 0 ? (
            <Empty>No weddings on the books yet.</Empty>
          ) : (
            <div className="space-y-3">
              {onBooks.slice(0, 5).map((p) => (
                <Link
                  key={p.id}
                  to="/weddings/projects/$id"
                  params={{ id: p.id }}
                  className="flex items-center gap-3 rounded-2xl border border-[#3B5C61] bg-white/[0.05] p-4 transition-colors hover:border-[#D8B98A]/45 hover:bg-white/[0.08]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D8B98A]/15 text-[#D8B98A]">
                    <Heart className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[#F1EDE4]">{p.clients?.name ?? p.name}</p>
                    <p className="truncate text-xs text-[#F1EDE4]/60">{p.wedding_venue || p.wedding_package || "Venue to confirm"}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-[#F1EDE4]">{fmtDate(p.wedding_date)}</p>
                    <p className="text-xs text-[#8FD3A8]">{(daysTo(p.wedding_date) ?? -1) >= 0 ? countdown(p.wedding_date) : "After the day"}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-xl text-[#F1EDE4]">Latest enquiries</h2>
            <Link to="/weddings/enquiries" className="text-xs font-semibold text-[#D8B98A] underline-offset-4 hover:underline">Enquiries inbox</Link>
          </div>
          {enquiries.length === 0 ? (
            <Empty>No enquiries yet · anything sent through the weddings quote and contact forms lands here.</Empty>
          ) : (
            <div className="space-y-3">
              {enquiries.slice(0, 5).map((e) => (
                <Link
                  key={e.id}
                  to="/weddings/enquiries"
                  className="flex items-center gap-3 rounded-2xl border border-[#3B5C61] bg-white/[0.05] p-4 transition-colors hover:border-[#D8B98A]/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[#F1EDE4]">{e.names}</p>
                    <p className="truncate text-xs text-[#F1EDE4]/60">
                      {new Date(e.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                      {e.wedding_date ? ` · ${e.wedding_date}` : ""}
                      {e.estimated_total ? ` · ${money(e.estimated_total)}` : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${stageTone[e.status] ?? "bg-white/10 text-[#F1EDE4]/60"}`}>
                    {ENQUIRY_STAGES.find((s) => s.value === e.status)?.label ?? e.status}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
