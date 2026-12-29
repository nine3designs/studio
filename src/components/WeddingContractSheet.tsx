import type { Ref } from "react";
import { Blocks, parseBlocks } from "@/components/DocumentSheet";
import { WEDDING_LOGO_URL } from "@/components/WeddingDocument";

/* Nine3 Weddings agreement sheet · same porcelain / navy / bronze skin as the
   wedding quotes and invoices so a signed contract sits beside them neatly. */

export type WeddingContractData = {
  title: string;
  body?: string | null;
  status?: string | null;
  accepted_name?: string | null;
  accepted_at?: string | null;
  created_at?: string | null;
  couple: string;
  email?: string | null;
  phone?: string | null;
  weddingDate?: string | null;
  venue?: string | null;
  packageName?: string | null;
  price?: number | null;
};

const INK = "#132C34";
const BRONZE = "#614820";
const PAPER = "#F4F0E7";
const HEAD = "'League Spartan', 'Montserrat', sans-serif";
const BODY = "'Montserrat', sans-serif";
const SERIF = "'Playfair Display', serif";
const SCRIPT = "'Allura', cursive";

function dmy(d?: string | null) {
  if (!d) return "";
  const x = new Date(d.length === 10 ? d + "T00:00:00" : d);
  if (isNaN(x.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(x.getDate())}/${p(x.getMonth() + 1)}/${x.getFullYear()}`;
}

export function WeddingContractSheet({ contract, ref }: { contract: WeddingContractData; ref?: Ref<HTMLDivElement> }) {
  const signed = contract.status === "accepted";
  const info: [string, string][] = [
    ["Couple", contract.couple || "·"],
    ["Wedding date", contract.weddingDate ? dmy(contract.weddingDate) : "·"],
    ["Venue", contract.venue || "·"],
  ];

  return (
    <div
      ref={ref}
      className="doc-sheet contract-doc relative mx-auto w-full max-w-[820px] overflow-hidden shadow-sm"
      style={{ background: PAPER, color: INK, fontFamily: BODY, minHeight: 1120 }}
    >
      <div className="px-[76px] pb-[44px] pt-[44px]">
        {/* header */}
        <div className="text-center">
          <img src={WEDDING_LOGO_URL} alt="Nine3 Weddings" className="mx-auto h-[104px] w-auto" />
          <p className="mt-3" style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: 17 }}>
            Your Dream. Our Design.
          </p>
          <p className="mt-1 text-[12.5px]">e: weddings@nine3designs.co.uk</p>
        </div>

        {/* title */}
        <p
          className="mt-9 text-center"
          style={{ fontFamily: HEAD, fontSize: 32, letterSpacing: "0.05em", color: BRONZE }}
        >
          AGREEMENT
        </p>
        <p className="mt-1 text-center text-[15px] opacity-80">{dmy(contract.accepted_at || contract.created_at)}</p>

        {/* details */}
        <div className="mt-9 grid grid-cols-3 gap-6">
          {info.map(([k, v]) => (
            <div key={k}>
              <p
                className="border-t-[1.5px] pt-2 text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ borderColor: INK, fontFamily: HEAD }}
              >
                {k}
              </p>
              <p className="mt-1.5 text-[15px] font-semibold leading-snug">{v}</p>
            </div>
          ))}
        </div>

        {/* agreement wording */}
        <div className="mt-9">
          <p style={{ fontFamily: HEAD, fontSize: 21, letterSpacing: "0.03em" }}>{contract.title}</p>
          <div className="mt-2 h-[1.5px] w-full" style={{ background: INK }} />
          <div className="doc-body mt-3" style={{ fontFamily: BODY, color: INK }}>
            <Blocks blocks={parseBlocks(contract.body ?? "")} />
          </div>
        </div>

        {/* signatures */}
        <div className="mt-12 grid grid-cols-2 gap-12">
          <div>
            <div className="h-[38px] border-b-[1.5px]" style={{ borderColor: INK }} />
            <p className="mt-2 text-[12px] font-bold uppercase tracking-[0.12em]" style={{ fontFamily: HEAD }}>
              Nine3 Weddings
            </p>
            <p className="text-[12.5px] opacity-75">Date {signed ? dmy(contract.accepted_at) : "____________"}</p>
          </div>
          <div>
            <div className="flex h-[38px] items-end border-b-[1.5px]" style={{ borderColor: INK }}>
              {signed && (
                <span style={{ fontFamily: SCRIPT, fontSize: 30, lineHeight: 1 }}>
                  {contract.accepted_name || contract.couple}
                </span>
              )}
            </div>
            <p className="mt-2 text-[12px] font-bold uppercase tracking-[0.12em]" style={{ fontFamily: HEAD }}>
              {contract.couple || "Couple"}
            </p>
            <p className="text-[12.5px] opacity-75">Date {signed ? dmy(contract.accepted_at) : "____________"}</p>
          </div>
        </div>

        <div className="mt-10 h-[1.5px] w-full" style={{ background: INK }} />
        <p className="mt-3 text-center text-[12px] tracking-[0.06em] opacity-80">
          Nine3 Weddings · weddings@nine3designs.co.uk · nine3designs.co.uk
        </p>
      </div>
    </div>
  );
}
