/**
 * One-click "Download PDF".
 *
 * Rasterises a DOM node into a real A4 PDF file and saves it straight to the
 * browser downloads folder, so there is no print dialog to wade through.
 * The two libraries it needs (html2canvas-pro + jsPDF, ~570 KB) are pulled
 * from a CDN the first time the button is used, then cached for the session.
 */

type H2C = (el: HTMLElement, opts?: Record<string, unknown>) => Promise<HTMLCanvasElement>;
type Libs = { h2c: H2C; JsPdf: new (o?: Record<string, unknown>) => any };

const SOURCES = [
  {
    h2c: "https://cdn.jsdelivr.net/npm/html2canvas-pro@1.5.8/dist/html2canvas-pro.min.js",
    jspdf: "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js",
  },
  {
    h2c: "https://unpkg.com/html2canvas-pro@1.5.8/dist/html2canvas-pro.min.js",
    jspdf: "https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js",
  },
];

const pending = new Map<string, Promise<void>>();

function loadScript(src: string): Promise<void> {
  const cached = pending.get(src);
  if (cached) return cached;
  const p = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.crossOrigin = "anonymous";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.appendChild(s);
  });
  pending.set(src, p);
  return p;
}

async function ensureLibs(): Promise<Libs> {
  const w = window as any;
  if (w.html2canvas && w.jspdf?.jsPDF) return { h2c: w.html2canvas, JsPdf: w.jspdf.jsPDF };
  for (const src of SOURCES) {
    try {
      if (!w.html2canvas) await loadScript(src.h2c);
      if (!w.jspdf?.jsPDF) await loadScript(src.jspdf);
      if (w.html2canvas && w.jspdf?.jsPDF) return { h2c: w.html2canvas, JsPdf: w.jspdf.jsPDF };
    } catch {
      /* try the next CDN */
    }
  }
  throw new Error("PDF libraries unavailable");
}

/** Canvas is the easiest way to turn oklch()/lab()/color-mix() into plain rgb(). */
function toRgb(ctx: CanvasRenderingContext2D, value: string): string {
  if (!value) return value;
  if (!/oklch|oklab|lab\(|lch\(|color\(|color-mix|hwb|light-dark/i.test(value)) return value;
  const prev = ctx.fillStyle;
  try {
    ctx.fillStyle = "#000000";
    ctx.fillStyle = value;
    const out = ctx.fillStyle as string;
    ctx.fillStyle = prev;
    return out;
  } catch {
    return value;
  }
}

/**
 * html2canvas can't paint clip-path, and Tailwind v4 emits modern colour
 * functions it may not recognise, so flatten both before the snapshot.
 */
function tidyClone(doc: Document) {
  const ctx = doc.createElement("canvas").getContext("2d");
  if (!ctx) return;
  doc.querySelectorAll<HTMLElement>("*").forEach((node) => {
    const style = node.style;
    if (!style) return;
    try {
      const cs = doc.defaultView?.getComputedStyle(node);
      if (cs) {
        style.color = toRgb(ctx, cs.color);
        if (cs.backgroundImage === "none") style.backgroundColor = toRgb(ctx, cs.backgroundColor);
        if (cs.borderTopColor !== cs.borderBottomColor || cs.borderTopColor !== cs.borderLeftColor) {
          style.borderTopColor = toRgb(ctx, cs.borderTopColor);
          style.borderRightColor = toRgb(ctx, cs.borderRightColor);
          style.borderBottomColor = toRgb(ctx, cs.borderBottomColor);
          style.borderLeftColor = toRgb(ctx, cs.borderLeftColor);
        } else {
          style.borderColor = toRgb(ctx, cs.borderTopColor);
        }
        if (cs.textDecorationColor) style.textDecorationColor = toRgb(ctx, cs.textDecorationColor);
      }
      const clip = style.clipPath;
      if (clip) {
        const flat = clip.replace(/\s+/g, " ").trim();
        style.clipPath = "none";
        (style as any).webkitClipPath = "none";
        // our invoice template's angled corner: polygon(0 0, 100% 0, 100% 100%)
        if (flat === "polygon(0 0, 100% 0, 100% 100%)") {
          const bg = style.backgroundColor || "#174B50";
          style.backgroundImage = `linear-gradient(to bottom left, ${bg} 50%, rgba(0,0,0,0) 50%)`;
        }
      }
    } catch {
      /* keep going · one odd node shouldn't kill the export */
    }
  });
}

function safeName(name: string) {
  return name.replace(/[^\w.\-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

/** Build a multi-page A4 PDF from a rendered canvas. */
function buildPdf(JsPdf: Libs["JsPdf"], canvas: HTMLCanvasElement, filename: string, single = false) {
  const PAGE_W = 210;
  const PAGE_H = 297;
  const pdf = new JsPdf({ unit: "mm", format: "a4", orientation: "portrait", compress: true });

  const aspect = canvas.height / canvas.width;
  const a4 = PAGE_H / PAGE_W;

  // Only a whisker of overflow gets nudged onto a single sheet. Anything
  // longer paginates at full size, so contracts land on two properly spaced
  // A4 pages instead of being shrunk to fit one.
  if (single || aspect <= a4 * 1.06) {
    const drawW = aspect <= a4 ? PAGE_W : PAGE_H / aspect;
    const drawH = aspect <= a4 ? aspect * PAGE_W : PAGE_H;
    pdf.addImage(
      canvas.toDataURL("image/jpeg", 0.94),
      "JPEG",
      (PAGE_W - drawW) / 2,
      0,
      drawW,
      drawH,
    );
    pdf.setProperties({ title: filename.replace(/\.pdf$/i, "") });
    return pdf;
  }

  const mmPerPx = PAGE_W / canvas.width;
  const slicePx = Math.max(1, Math.floor(PAGE_H / mmPerPx));
  const srcCtx = canvas.getContext("2d");
  // true when a pixel row is (almost) entirely white, i.e. a gap between lines
  const isGap = (row: number) => {
    if (!srcCtx) return false;
    try {
      const data = srcCtx.getImageData(0, row, canvas.width, 1).data;
      let inked = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] < 246 || data[i + 1] < 246 || data[i + 2] < 246) {
          inked += 1;
          if (inked > 2) return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  };
  const search = Math.round(slicePx * 0.07);
  let y = 0;
  while (y < canvas.height) {
    let h = Math.min(slicePx, canvas.height - y);
    // pull the page break back to the nearest blank line so no text is cut in half
    if (canvas.height - y > slicePx) {
      for (let d = 0; d <= search; d += 1) {
        const cut = y + slicePx - d;
        if (cut - y > slicePx * 0.6 && isGap(cut)) {
          h = cut - y;
          break;
        }
      }
    }
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = h;
    const ctx = slice.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, slice.width, h);
    ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (y > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, PAGE_W, h * mmPerPx);
    y += h;
  }
  pdf.setProperties({ title: filename.replace(/\.pdf$/i, "") });
  return pdf;
}

/** Build and save. */
function canvasToPdf(JsPdf: Libs["JsPdf"], canvas: HTMLCanvasElement, filename: string, single = false) {
  buildPdf(JsPdf, canvas, filename, single).save(filename);
}

export type PdfExportOptions = {
  /** Render the document at this CSS width (keeps desktop layout on small screens). */
  widthPx?: number;
  /** Extra pixel ratio for sharper output. */
  scale?: number;
  /** Squeeze the whole document onto one A4 sheet, even if it runs slightly long. */
  single?: boolean;
};

/** Render a DOM node to a white A4 canvas at print-friendly scale. */
async function elementToCanvas(el: HTMLElement, opts: PdfExportOptions = {}) {
  const { h2c } = await ensureLibs();
  try {
    await (document as any).fonts?.ready;
  } catch {
    /* fonts not critical */
  }

  const marker = "data-pdf-capture";
  el.setAttribute(marker, "1");
  let canvas: HTMLCanvasElement;
  try {
    const baseScale = opts.scale ?? Math.min(3, Math.max(2, 1640 / Math.max(320, el.offsetWidth)));
    canvas = await h2c(el, {
      scale: baseScale,
      backgroundColor: "#ffffff",
      useCORS: true,
      allowTaint: false,
      logging: false,
      onclone: (doc: Document) => {
        const target = doc.querySelector<HTMLElement>(`[${marker}]`);
        if (target && opts.widthPx) {
          target.style.width = `${opts.widthPx}px`;
          target.style.minWidth = `${opts.widthPx}px`;
          target.style.maxWidth = "none";
        }
        tidyClone(doc);
      },
    });
  } finally {
    el.removeAttribute(marker);
  }

  return canvas;
}

export async function downloadElementAsPdf(el: HTMLElement, filename: string, opts: PdfExportOptions = {}) {
  const { JsPdf } = await ensureLibs();
  const canvas = await elementToCanvas(el, opts);
  const name = /\.pdf$/i.test(filename) ? filename : `${filename}.pdf`;
  canvasToPdf(JsPdf, canvas, safeName(name), !!opts.single);
}

/**
 * Same render and pagination, but opens the PDF in a new tab instead of saving,
 * so a client can read a proposal or contract exactly as it was sent, then keep it.
 */
export async function openElementAsPdf(
  el: HTMLElement,
  filename: string,
  opts: PdfExportOptions & { win?: Window | null } = {},
) {
  const { JsPdf } = await ensureLibs();
  const canvas = await elementToCanvas(el, opts);
  const name = /\.pdf$/i.test(filename) ? filename : `${filename}.pdf`;
  const pdf = buildPdf(JsPdf, canvas, safeName(name), !!opts.single);
  const url = String(pdf.output("bloburl"));
  // Callers open a blank tab up front (popup blockers ignore an await), so we just point it here.
  const tab = opts.win ?? window.open(url, "_blank");
  if (tab) tab.location.href = url;
  else window.location.href = url;
  return url;
}
