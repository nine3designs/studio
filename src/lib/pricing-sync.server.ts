// TEMPORARY ops helper (removed after the 30 Nov 2026 pricing sync).
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type Pkg = { name: string; price: number; billing: string; description: string; features: string[] };

export const TARGETS: Pkg[] = [
  { name: "Logo · Basic", price: 349, billing: "one-off", description: "Two logo concepts with a colour palette, logo files and two rounds of revisions.", features: ["2 logo concepts", "Colour palette", "Logo files", "2 revision rounds"] },
  { name: "Logo · Premium", price: 585, billing: "one-off", description: "Full logo set with font pairing, every file type and three revision rounds.", features: ["3 logo concepts", "Full logo set · primary, secondary & icon", "Font pairing", "All file types", "3 revision rounds"] },
  { name: "Branding · Basic", price: 680, billing: "one-off", description: "A clean identity start: moodboard, primary logo and icon, colours and fonts.", features: ["Moodboard", "Primary logo + icon", "Colours & fonts", "Final files"] },
  { name: "Branding · Signature", price: 895, billing: "one-off", description: "The most popular identity package, with guidelines and launch templates.", features: ["Full logo suite", "Brand guidelines", "Business card + email signature", "Launch templates"] },
  { name: "Branding · Premium", price: 1395, billing: "one-off", description: "Everything in Signature plus brand strategy, social templates and a one-page website.", features: ["Everything in Signature", "Brand strategy + tone of voice", "Social template pack", "One-page website + 30 days support"] },
  { name: "Website · Landing Page", price: 595, billing: "one-off", description: "A one-page bespoke site with a contact form and basic SEO.", features: ["One-page bespoke site", "Contact form", "Basic SEO"] },
  { name: "Website · Standard", price: 1300, billing: "one-off", description: "Up to five pages, mobile responsive, with SEO and hosting set up.", features: ["Up to 5 pages", "Mobile-responsive", "SEO + hosting setup"] },
  { name: "Website · Premium", price: 2199, billing: "one-off", description: "Up to ten pages, strategy-led design and 30 days of support.", features: ["Up to 10 pages", "Strategy-led design", "Blog / booking / portfolio", "30 days support"] },
  { name: "Bespoke · Proof-of-Concept", price: 150, billing: "one-off", description: "A sample design direction before you commit · the £150 comes off your project when you continue.", features: ["Sample design direction", "£150 credited back when you continue"] },
  { name: "Bespoke · Brand Refresh", price: 749, billing: "one-off", description: "Modernise your existing brand without losing what people already know and love.", features: ["Refresh existing identity", "Updated logo, colours and fonts", "Final files"] },
  { name: "Bespoke · Website + Brand", price: 1495, billing: "one-off", description: "Identity and website designed and delivered as one joined-up project.", features: ["Brand identity", "Custom website", "One joined-up delivery"] },
  { name: "Bespoke · Brand Launch", price: 2499, billing: "one-off", description: "Everything a new business needs to launch with confidence.", features: ["Brand identity", "Website", "Launch collateral"] },
  { name: "Bespoke · Campaign / Event Design", price: 250, billing: "one-off", description: "Graphics for launches, events and promotions that stay on-brand.", features: ["On-brand campaign graphics", "Print and social formats"] },
];

// Existing rows that become a target package (keeps their ids for any proposal that references them)
const RENAMES: Record<string, string> = {
  "Branding · Starter": "Branding · Basic",
  "Website · Business": "Website · Standard",
  "Branding · Premium Brand Experience": "Branding · Premium",
};

// legacy rows retired from the pricing library
const LEGACY_DELETE = ["Brand Starter", "Brand Signature"];

const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

function groupOf(name: string) {
  if (/^extra/i.test(name)) return "extras";
  if (/^branding/i.test(name)) return "branding";
  if (/^logo/i.test(name)) return "logo";
  if (/^website/i.test(name)) return "website";
  if (/^bespoke/i.test(name)) return "bespoke";
  return "other";
}

const brief = (r: Record<string, unknown>) => ({ id: r.id, name: r.name, price: r.price, billing: r.billing, active: r.active });

export async function runPricingSync(action: "inspect" | "sync") {
  const { data: rows, error } = await supabaseAdmin.from("pricing_packages").select("*").order("price");
  if (error) return { ok: false, error: error.message };
  const before = (rows ?? []).map(brief);
  if (action === "inspect") return { ok: true, action, count: before.length, before };

  const log: Array<{ op: string; name: string; ok: boolean; error?: string }> = [];
  const byName = new Map<string, Record<string, unknown>[]>();
  for (const r of rows ?? []) {
    const k = norm(r.name);
    byName.set(k, [...(byName.get(k) ?? []), r]);
  }

  const usedIds = new Set<string>();
  const retired: Record<string, unknown>[] = [];
  const targetKeys = new Set(TARGETS.map((t) => norm(t.name)));

  for (const t of TARGETS) {
    const key = norm(t.name);
    const candidates = [...(byName.get(key) ?? [])];
    for (const [from, to] of Object.entries(RENAMES)) {
      if (norm(to) !== key) continue;
      candidates.push(...(byName.get(norm(from)) ?? []));
    }
    // prefer a legacy row (rename in place) over a duplicate created earlier
    candidates.sort((a, b) => Number(norm(a.name) === key) - Number(norm(b.name) === key));

    const keep = candidates[0];
    for (const dupe of candidates.slice(1)) retired.push(dupe);

    if (keep) {
      const renamed = norm(keep.name) !== key;
      const { error: e } = await supabaseAdmin
        .from("pricing_packages")
        .update({ name: t.name, price: t.price, billing: t.billing, description: t.description, features: t.features, active: true })
        .eq("id", keep.id);
      usedIds.add(String(keep.id));
      log.push({ op: renamed ? "rename" : "update", name: t.name, ok: !e, error: e?.message });
    } else {
      const { error: e } = await supabaseAdmin
        .from("pricing_packages")
        .insert({ name: t.name, price: t.price, billing: t.billing, description: t.description, features: t.features, active: true });
      log.push({ op: "insert", name: t.name, ok: !e, error: e?.message });
    }
  }

  const legacy = new Set(LEGACY_DELETE.map((n) => norm(n)));
  const toDelete = [...retired];
  for (const r of rows ?? []) {
    if (usedIds.has(String(r.id))) continue;
    if (toDelete.some((d) => String(d.id) === String(r.id))) continue;
    const name = String(r.name ?? "");
    if (targetKeys.has(norm(name))) continue;
    const managed = ["logo", "branding", "website", "bespoke"].includes(groupOf(name)) || legacy.has(norm(name));
    if (!managed) continue;
    toDelete.push(r);
  }

  for (const r of toDelete) {
    const { error: e } = await supabaseAdmin.from("pricing_packages").delete().eq("id", r.id);
    log.push({ op: "delete", name: String(r.name ?? ""), ok: !e, error: e?.message });
  }

  const { data: after } = await supabaseAdmin.from("pricing_packages").select("id, name, price, billing, active").order("price");
  return { ok: true, action, count: (after ?? []).length, log, after, before };
}
