import type { Ref } from "react";
import { invoiceTotals, money, type LineItem } from "@/lib/format";

/* Nine3 Weddings paperwork · own quote and invoice template (porcelain sheet,
   navy type, bronze accents) so it never looks like a Nine3 Studio document. */

export type WeddingDocData = {
  number: string;
  issue_date: string;
  due_date?: string | null;
  status: string;
  items: LineItem[];
  tax_rate?: number | string | null;
  notes?: string | null;
  paid_at?: string | null;
  deposit?: number | null;
  deposit_paid?: boolean | null;
  client?: {
    name?: string | null;
    company?: string | null;
    email?: string | null;
    phone?: string | null;
  } | null;
};

const INK = "#132C34";
const BRONZE = "#614820";
const PAPER = "#F4F0E7";
const HEAD = "'League Spartan', 'Montserrat', sans-serif";
const BODY = "'Montserrat', sans-serif";
const SCRIPT = "'Allura', cursive";
const SERIF = "'Playfair Display', serif";

export const WEDDING_LOGO_URL = "/branding/nine3-weddings-logo.png";

function dmy(d?: string | null) {
  if (!d) return "";
  const x = new Date(d.length === 10 ? d + "T00:00:00" : d);
  if (isNaN(x.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(x.getDate())}/${p(x.getMonth() + 1)}/${String(x.getFullYear())}`;
}

export function WeddingDocument({ doc, ref }: { doc: WeddingDocData; ref?: Ref<HTMLDivElement> }) {
  const isQuote = String(doc.status ?? "").startsWith("quote");
  const items = doc.items ?? [];
  const taxRate = Number(doc.tax_rate ?? 0);
  const t = invoiceTotals(items, taxRate);
  const paid = !isQuote && doc.status === "paid";
  const balance = paid ? 0 : t.total;
  const dep =
    !isQuote && doc.deposit != null && Number(doc.deposit) > 0 && Math.abs(Number(doc.deposit) - t.total) > 0.005
      ? Number(doc.deposit)
      : null;
  const dateLabel = isQuote ? "DATE OF QUOTE:" : "DATE OF INVOICE:";
  const numLabel = isQuote ? "QUOTE NUMBER:" : "INVOICE NUMBER:";

  const row = (label: string, value: string, strong = false) => (
    <div className="flex items-end justify-end gap-4">
      <span className="font-bold tracking-[0.06em]" style={{ fontFamily: HEAD }}>{label}</span>
      <span
        className="inline-block w-[110px] border-b-[1.5px] text-right font-bold"
        style={{ borderColor: INK }}
      >
        {value}
      </span>
    </div>
  );

  return (
    <div
      ref={ref}
      className="relative mx-auto w-full max-w-[820px] overflow-hidden shadow-sm"
      style={{ background: PAPER, color: INK, fontFamily: BODY, minHeight: 1120 }}
    >
      <div className="px-[80px] pb-[40px] pt-[44px]">
        {/* header */}
        <div className="text-center">
          <img src={WEDDING_LOGO_URL} alt="Nine3 Weddings" className="mx-auto h-[104px] w-auto" />
          <p className="mt-3" style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: 17 }}>
            Your Dream. Our Design.
          </p>
          <p className="mt-1 text-[12.5px]">e: weddings@nine3designs.co.uk</p>
        </div>

        {/* couple + dates */}
        <div className="mt-10 flex items-start justify-between gap-8">
          <div className="min-w-0">
            <p style={{ fontFamily: HEAD, fontSize: 25, letterSpacing: "0.02em" }}>
              {isQuote ? "QUOTE TO" : "INVOICE TO"}
            </p>
            <p className="mt-3 text-[18px] font-semibold leading-snug">{doc.client?.name ?? "·"}</p>
            {doc.client?.company && <p className="text-[14px] leading-relaxed">{doc.client.company}</p>}
            {doc.client?.email && <p className="text-[14px] leading-relaxed">{doc.client.email}</p>}
            {doc.client?.phone && <p className="text-[14px] leading-relaxed">{doc.client.phone}</p>}
          </div>
          <div className="shrink-0 pt-1 text-right text-[15px] leading-relaxed">
            <p>
              <span className="font-bold tracking-[0.04em]">{dateLabel}</span> {dmy(doc.issue_date)}
            </p>
            <p className="mt-2">
              <span className="font-bold tracking-[0.04em]">{numLabel}</span> {doc.number}
            </p>
            {isQuote && doc.due_date && (
              <p className="mt-2">
                <span className="font-bold tracking-[0.04em]">VALID UNTIL:</span> {dmy(doc.due_date)}
              </p>
            )}
          </div>
        </div>

        {/* title */}
        <p
          className="mt-8"
          style={{ fontFamily: HEAD, fontSize: 33, letterSpacing: "0.04em", color: isQuote ? INK : BRONZE }}
        >
          {isQuote ? "QUOTE" : "INVOICE"}
        </p>

        <p className="mt-2" style={{ fontFamily: HEAD, fontSize: 19, letterSpacing: "0.04em" }}>
          DESCRIPTION
        </p>
        <div className="mt-2 h-[1.5px] w-full" style={{ background: INK }} />

        {/* items */}
        <div className="min-h-[190px] py-5">
          {items.length === 0 ? (
            <p className="text-[14px] opacity-50">·</p>
          ) : (
            items.map((it, k) => (
              <div key={k} className="mb-4 flex items-start justify-between gap-6">
                <div className="min-w-0">
                  <p className="whitespace-pre-wrap text-[15px] font-semibold leading-relaxed">
                    {it.description || "·"}
                  </p>
                  {Number(it.quantity) > 1 && (
                    <p className="mt-0.5 text-[13px] opacity-80">
                      {it.quantity} × {money(it.rate)}
                    </p>
                  )}
                </div>
                <p className="shrink-0 text-[15px] font-semibold">{money(Number(it.quantity) * Number(it.rate))}</p>
              </div>
            ))
          )}
          {doc.notes && (
            <p className="mt-4 whitespace-pre-wrap text-[13px] leading-relaxed opacity-90">{doc.notes}</p>
          )}
        </div>

        <div className="h-[1.5px] w-full" style={{ background: INK }} />

        {/* totals */}
        <div className="ml-auto mt-4 w-[52%] space-y-2.5 text-[15px]">
          {!isQuote && taxRate > 0 && row("SUBTOTAL", money(t.subtotal))}
          {!isQuote && taxRate > 0 && row(`VAT (${taxRate}%)`, money(t.tax))}
          {row("TOTAL :", money(t.total))}
          {isQuote && row("DEPOSIT DUE (50%):", money(t.total / 2))}
          {isQuote && row("BALANCE ON COMPLETION:", money(t.total - t.total / 2))}
          {dep !== null && row(doc.deposit_paid ? "DEPOSIT PAID (50%):" : "DEPOSIT DUE (50%):", money(dep))}
          {dep !== null && row("BALANCE ON COMPLETION:", money(t.total - dep))}
          {!isQuote && dep === null && row("BALANCE DUE:", money(balance))}
        </div>

        {/* sign off */}
        <div className="mt-10">
          <p style={{ fontFamily: SCRIPT, fontSize: 46, lineHeight: 1 }}>Thank You</p>
          <p className="mt-2 text-[14px] font-semibold tracking-[0.06em]" style={{ fontFamily: HEAD }}>
            -NINE3 WEDDINGS
          </p>
        </div>

        <div className="mt-8 h-[1.5px] w-full" style={{ background: INK }} />

        {/* payment + notes */}
        <div className="mt-5 grid grid-cols-[0.85fr_1.45fr] gap-8 text-[13px] leading-relaxed">
          <div>
            <p className="font-bold tracking-[0.08em]" style={{ fontFamily: HEAD, fontSize: 15 }}>
              PAYMENT METHOD
            </p>
            <p className="mt-2">
              <span className="font-bold">Bank Transfer:</span> Mettle Bank
            </p>
            <p className="font-bold">Nine3 Designs</p>
            <p className="mt-1">
              <span className="font-bold">Sort Code:</span> 04-03-33
            </p>
            <p className="mt-1">
              <span className="font-bold">Account Number:</span> 40426946
            </p>
          </div>
          <div>
            <p className="font-bold tracking-[0.08em]" style={{ fontFamily: HEAD, fontSize: 15 }}>
              PLEASE NOTE:
            </p>
            {isQuote ? (
              <>
                <p className="mt-2">
                  All prices quoted for <span className="font-bold">printed</span> items are valid for{" "}
                  <span className="font-bold">7 days</span> from the date of this quotation. As printing and
                  material costs can change, prices may be revised after this period if your order has not yet
                  been confirmed. Any changes will always be discussed with you before proceeding.
                </p>
                <p className="mt-2">
                  A 50% <span className="underline">non-refundable</span> deposit is required to secure your
                  wedding order. The remaining balance must be paid before artwork is sent to print/websites go
                  live.
                </p>
              </>
            ) : (
              <p className="mt-2">
                Payment due immediately for urgent orders. Overdue payments will incur statutory interest charged
                at 8% of the invoice total plus the Bank of England base rate and a £50.00 Compensation Charge
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="pb-7 text-center text-[13px] font-semibold tracking-[0.06em]">
        {numLabel} {doc.number}
      </div>
    </div>
  );
}
