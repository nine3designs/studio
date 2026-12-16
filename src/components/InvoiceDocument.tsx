import type { Ref } from "react";
import { invoiceTotals, LOGO_WORDMARK_LIGHT_URL, money, type LineItem } from "@/lib/format";

export type InvoiceDoc = {
  number: string;
  issue_date: string;
  due_date?: string | null;
  status: string;
  items: LineItem[];
  tax_rate: number;
  notes?: string | null;
  /** "deposit" (50% up front) or "full" (pay the whole amount to proceed). */
  payment_option?: string | null;
  client?: { name: string; company?: string | null; email?: string | null } | null;
};

const PETROL = "#174B50";
const PORCELAIN = "#F5F1E8";
const MIST = "#B3C3C4";
const PAPER = "#DCDFDA";
const INK = "#131717";
const SIGNATURE_URL = "/branding/nine3-signature.png";

function dmy(d?: string | null) {
  if (!d) return "";
  const x = new Date(d.length === 10 ? d + "T00:00:00" : d);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(x.getDate())}/${p(x.getMonth() + 1)}/${String(x.getFullYear()).slice(2)}`;
}

export function InvoiceDocument({ inv, ref }: { inv: InvoiceDoc; ref?: Ref<HTMLDivElement> }) {
  const t = invoiceTotals(inv.items, inv.tax_rate);
  const isQuote = inv.status.startsWith("quote");
  const payFull = inv.payment_option === "full";
  const docLabel = isQuote ? "QUOTE" : "INVOICE";
  return (
    <div
      ref={ref}
      className="invoice-doc relative mx-auto w-full max-w-[820px] overflow-hidden bg-white shadow-sm"
      style={{ fontFamily: "'Montserrat', sans-serif", color: PETROL, minHeight: 1120 }}
    >
      {/* background bands */}
      <div className="absolute inset-x-0 top-0" style={{ height: 300, background: PETROL }} />
      <div className="absolute inset-x-0" style={{ top: 300, bottom: 48, background: MIST }} />

      {/* teal header */}
      <div className="relative z-10 flex items-start justify-between px-10 pt-10">
        <img src={LOGO_WORDMARK_LIGHT_URL} alt="Nine3 Designs" className="h-16 w-auto" />
        <div className="text-right text-white">
          <p className="text-[26px] font-bold leading-tight">{inv.client?.name ?? "·"}</p>
          {inv.client?.company && <p className="text-sm text-white/85">{inv.client.company}</p>}
          {inv.client?.email && <p className="text-sm text-white/85">{inv.client.email}</p>}
        </div>
      </div>

      {/* cream card with angled top-right cut */}
      <div className="relative z-10 mx-10 mt-10 rounded-[28px]" style={{ background: PORCELAIN }}>
        {/* angled notch · a CSS border triangle rather than clip-path, so it also
            renders cleanly when the sheet is rasterised for the PDF export */}
        <div
          className="absolute right-0 top-0"
          style={{
            width: 0,
            height: 0,
            borderTopWidth: 0,
            borderRightWidth: 281,
            borderBottomWidth: 118,
            borderLeftWidth: 0,
            borderStyle: "solid",
            borderRightColor: PETROL,
            borderBottomColor: "transparent",
            borderTopColor: "transparent",
            borderLeftColor: "transparent",
          }}
        />
        <div className="relative px-10 pb-8 pt-9">
          <h1 className="font-heading text-[56px] font-bold leading-none tracking-tight" style={{ color: PETROL, fontFamily: "'Montserrat', sans-serif", fontWeight: 800 }}>
            {docLabel}
          </h1>

          <div className="mt-6 grid grid-cols-[1.2fr_1fr] items-end gap-6 text-[15px]">
            <div>
              <p className="font-bold tracking-wide">PAYABLE TO : NINE3 DESIGNS</p>
              <p className="mt-3 font-bold tracking-wide">BANK DETAILS</p>
              <p className="mt-1">SORT CODE:</p>
              <p className="font-semibold">04-03-33</p>
              <p className="mt-1">ACCOUNT NUMBER:</p>
              <p className="font-semibold">40426946</p>
            </div>
            <div className="pb-1 text-right">
              <p><span className="font-semibold">{isQuote ? "DATE OF QUOTE:" : "DATE OF INVOICE:"}</span> {dmy(inv.issue_date)}</p>
              {isQuote && inv.due_date && <p className="mt-1"><span className="font-semibold">VALID UNTIL:</span> {dmy(inv.due_date)}</p>}
              <p className="mt-1"><span className="font-semibold">REFERENCE:</span> {inv.number}</p>
            </div>
          </div>

          {/* items table */}
          <div className="mt-7">
            <div className="grid grid-cols-[1fr_90px_110px] items-center text-[13px] font-bold tracking-[0.15em] text-white" style={{ background: INK, minHeight: 46 }}>
              <span className="pl-6">ITEM DESCRIPTION</span>
              <span className="text-center">QTY</span>
              <span className="pr-6 text-right">PRICE</span>
            </div>
            <div style={{ background: PAPER, minHeight: 268 }}>
              {inv.items.map((i, k) => (
                <div key={k} className="grid grid-cols-[1fr_90px_110px] items-start px-6 py-3 text-[14px]">
                  <span className="whitespace-pre-wrap pr-4">{i.description || "·"}</span>
                  <span className="text-center">{i.quantity}</span>
                  <span className="text-right font-semibold">{money(Number(i.quantity) * Number(i.rate))}</span>
                </div>
              ))}
            </div>
          </div>

          {/* totals */}
          <div className="mt-7 ml-auto w-[62%] space-y-3 text-[15px]">
            {Number(inv.tax_rate) > 0 && (
              <div className="flex items-end justify-end gap-3">
                <span className="font-bold tracking-wide">VAT ({inv.tax_rate}%):</span>
                <span className="inline-block w-40 border-b-2 text-right font-bold" style={{ borderColor: PETROL }}>{money(t.tax)}</span>
              </div>
            )}
            <div className="flex items-end justify-end gap-3">
              <span className="font-bold tracking-wide">GRAND TOTAL:</span>
              <span className="inline-block w-44 border-b-2 text-right font-bold" style={{ borderColor: PETROL }}>{money(t.total)}</span>
            </div>
            {payFull ? (
              <div className="flex items-end justify-end gap-3">
                <span className="font-bold tracking-wide">{isQuote ? "PAYABLE IN FULL:" : "AMOUNT DUE:"}</span>
                <span className="inline-block w-44 border-b-2 text-right font-bold" style={{ borderColor: PETROL }}>{money(t.total)}</span>
              </div>
            ) : (
              <div className="flex items-end justify-end gap-3">
                <span className="font-bold tracking-wide">DEPOSIT AMOUNT (50%):</span>
                <span className="inline-block w-40 border-b-2 text-right font-bold" style={{ borderColor: PETROL }}>{money(t.total / 2)}</span>
              </div>
            )}
          </div>

          {/* notes */}
          <div className="mt-8">
            <p className="text-[15px] font-bold tracking-wide">NOTES:</p>
            {inv.notes && <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed">{inv.notes}</p>}
          </div>

          {/* terms + signature */}
          <div className="mt-8 flex items-end justify-between gap-6">
            <div className="max-w-[62%]">
              <p className="text-[15px] font-bold">Terms and Conditions:</p>
              {isQuote && payFull ? (
                <p className="mt-1 text-[14px] italic leading-relaxed">
                  Quotes are valid for <span className="font-bold not-italic">14 days</span> from the date on this document. This piece of work is payable <span className="font-bold not-italic">in full</span> to proceed, so there is no 50% deposit split. Designs stay watermarked until payment clears.
                </p>
              ) : isQuote ? (
                <p className="mt-1 text-[14px] italic leading-relaxed">
                  Quotes are valid for <span className="font-bold not-italic">14 days</span> from the date on this document. Once the quote is agreed an invoice will follow. For your order to proceed we require a <span className="font-bold not-italic">50% Deposit</span> with the remaining amount to be paid once final proofs are signed off. Your designs will be watermarked and full versions will not be sent until the balance has been received.
                </p>
              ) : (
                <p className="mt-1 text-[14px] italic leading-relaxed">
                  Payment due within <span className="font-bold not-italic">7 days</span> of receipt of invoice. Overdue payments will incur statutory interest charged at 8% of the invoice total plus the Bank of England base rate and a £50.00 Compensation Charge
                </p>
              )}
            </div>
            <img src={SIGNATURE_URL} alt="" className="mb-1 h-24 w-auto shrink-0" />
          </div>
        </div>
      </div>

      {/* footer on mist */}
      <div className="relative z-10 py-6 text-center text-[14px]" style={{ color: PETROL }}>
        e: hello@nine3designs.co.uk
      </div>
    </div>
  );
}
