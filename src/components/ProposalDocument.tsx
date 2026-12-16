import type { Ref } from "react";
import { LOGO_WORDMARK_PETROL_URL } from "@/lib/format";
import { parseBlocks, Blocks } from "@/components/DocumentSheet";

export type DocMeta = {
  kind: string;
  title: string;
  clientName?: string;
  business?: string;
  email?: string;
  project?: string;
  agreementDate?: string;
  priceTotal?: string;
  designerDate?: string;
};

const INK = "#131717";
const PETROL = "#174B50";

// Branded proposal/contract sheet matching Nat's template: slim header with
// client email + name + business on the left, Nine3 wordmark on the right,
// big document title, CLIENT / PROJECT / AGREEMENT DATE info grid, body
// sections, price line, dual signature blocks and contact footer.
// Spacing is deliberately tight so a full proposal lands on one A4 page
// without the PDF export shrinking it to unreadable.
export function ProposalDocument({ meta, body, signatureUrl, ref }: { meta: DocMeta; body: string; signatureUrl?: string; ref?: Ref<HTMLDivElement> }) {
  const label = meta.kind === "contract" ? "CONTRACT" : "PROPOSAL";
  const sigLine = <span className="mt-5 block border-t border-[#131717]/50" style={{ width: "9rem" }} />;
  return (
    <div
      ref={ref}
      className={`print-area doc-sheet proposal-doc relative mx-auto w-full max-w-[820px] overflow-hidden bg-white px-9 py-7 shadow-sm md:px-11 ${meta.kind === "contract" ? "contract-doc" : ""}`}
      style={{ color: INK, fontFamily: "'Montserrat', sans-serif", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
    >
      {/* header */}
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          {meta.email && <p className="text-[10px] leading-tight tracking-wide text-[#131717]/70">{meta.email}</p>}
          <p className="mt-0.5 text-[12.5px] font-bold uppercase leading-tight tracking-[0.08em]" style={{ color: INK }}>
            {meta.clientName || "\u00A0"}
          </p>
          {meta.business && <p className="text-[12.5px] font-bold uppercase leading-tight tracking-[0.08em]">{meta.business}</p>}
        </div>
        <img src={LOGO_WORDMARK_PETROL_URL} alt="Nine3 Designs" className="h-8 w-auto shrink-0" />
      </div>

      {/* title */}
      <h1 className="mt-4 text-center font-heading text-[25px] font-bold leading-none tracking-[0.02em]" style={{ color: INK, fontFamily: "'Montserrat', sans-serif" }}>
        {label}
      </h1>

      {/* info grid */}
      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="border-l-2 pl-2.5" style={{ borderColor: PETROL }}>
          <p className="text-[8.5px] font-bold uppercase leading-none tracking-[0.2em] text-[#131717]/60">Client</p>
          <p className="mt-1 text-[12px] font-semibold leading-snug">{meta.clientName || "\u00A0"}</p>
        </div>
        <div className="border-l-2 pl-2.5" style={{ borderColor: PETROL }}>
          <p className="text-[8.5px] font-bold uppercase leading-none tracking-[0.2em] text-[#131717]/60">Project</p>
          <p className="mt-1 text-[12px] font-semibold leading-snug">{meta.project || "\u00A0"}</p>
        </div>
        <div className="border-l-2 pl-2.5" style={{ borderColor: PETROL }}>
          <p className="text-[8.5px] font-bold uppercase leading-none tracking-[0.2em] text-[#131717]/60">Agreement date</p>
          <p className="mt-1 text-[12px] font-semibold leading-snug">{meta.agreementDate || "\u00A0"}</p>
        </div>
      </div>

      {/* body sections */}
      <div className="doc-body mt-4">
        <Blocks blocks={parseBlocks(body)} />
      </div>

      {/* price line */}
      {meta.priceTotal && (
        <h2 className="doc-h2 mt-3.5 text-center !text-[15px]" style={{ color: INK }}>
          {meta.project ? `${meta.project} · ` : ""}{meta.priceTotal}
        </h2>
      )}

      {/* signatures */}
      <div className="mt-6 grid grid-cols-1 gap-8 sm:grid-cols-2">
        <div>
          <p className="text-[8.5px] font-bold uppercase leading-none tracking-[0.25em] text-[#131717]/60">Client</p>
          <p className="mt-2 text-[12px] font-semibold leading-snug">{meta.clientName}</p>
          {meta.business && <p className="text-[11px] leading-snug">Business: {meta.business}</p>}
          <p className="mt-3.5 text-[11px] leading-snug">Date: {meta.agreementDate || "______________"}</p>
          {signatureUrl && <img src={signatureUrl} alt="Client signature" className="mt-2 h-12 w-auto" />}
          {sigLine}
          <p className="mt-0.5 text-[10px] text-[#131717]/60">Signature</p>
        </div>
        <div>
          <p className="text-[8.5px] font-bold uppercase leading-none tracking-[0.25em]" style={{ color: PETROL }}>Nine3 Designs</p>
          <p className="mt-2 text-[12px] font-semibold leading-snug">Natalie</p>
          <p className="text-[11px] leading-snug">Business: Nine3Designs</p>
          <p className="mt-3.5 text-[11px] leading-snug">Date: {meta.designerDate || "______________"}</p>
          {sigLine}
          <p className="mt-0.5 text-[10px] text-[#131717]/60">Signature</p>
        </div>
      </div>

      <footer className="mt-5 text-center text-[11px]" style={{ color: INK }}>
        e: hello@nine3designs.co.uk
      </footer>
    </div>
  );
}
