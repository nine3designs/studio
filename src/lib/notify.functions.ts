import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

// Client update emails. Sends through Resend when RESEND_API_KEY is set as a worker secret,
// and reports back honestly when it is not, so the studio UI never claims a silent send.

const PORTAL_BASE = "https://studio.nine3designs.co.uk";

function shell(name: string, heading: string, body: string, portalUrl: string) {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#F5F1E8;font-family:Helvetica,Arial,sans-serif;color:#272B2B">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F1E8;padding:28px 14px">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid rgba(23,75,80,.15);border-radius:16px;overflow:hidden">
        <tr><td style="background:#174B50;padding:20px 24px">
          <p style="margin:0;color:#F5F1E8;font-size:15px;letter-spacing:.22em;text-transform:uppercase">Nine3 Designs</p>
        </td></tr>
        <tr><td style="padding:26px 24px 8px">
          <p style="margin:0 0 6px;font-size:13px;color:#174B50;letter-spacing:.14em;text-transform:uppercase">Update for ${name}</p>
          <h1 style="margin:0;font-size:22px;line-height:1.3;color:#174B50">${heading}</h1>
        </td></tr>
        <tr><td style="padding:12px 24px 24px;font-size:15px;line-height:1.6;color:#272B2B">${body}</td></tr>
        <tr><td style="padding:0 24px 28px">
          <a href="${portalUrl}" style="display:inline-block;background:#174B50;color:#F5F1E8;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:10px">Open your portal</a>
        </td></tr>
        <tr><td style="padding:16px 24px;background:#DEE9E9;color:#174B50;font-size:12px;line-height:1.6">
          You are receiving this because email updates are switched on for your project. Reply to this email to change that.
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:11px;color:#174B50;opacity:.7">Nine3 Designs · Your Vision. Our Design.</p>
    </td></tr>
  </table></body></html>`;
}

export const sendClientUpdateEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { clientId: string; subject?: string; heading?: string; message?: string }) => ({
    clientId: String(d?.clientId ?? ""),
    subject: String(d?.subject ?? "An update from Nine3 Designs").slice(0, 160),
    heading: String(d?.heading ?? "An update from Nine3 Designs").slice(0, 160),
    message: String(d?.message ?? "").slice(0, 2000),
  }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.clientId) throw new Error("Pick a client first.");
    const { data: client } = await supabaseAdmin
      .from("clients")
      .select("id, name, email, portal_token, portal_slug, portal_prefs")
      .eq("id", data.clientId)
      .maybeSingle();
    if (!client) throw new Error("That client could not be found.");
    const c = client as Any;
    const email = String(c.email ?? "").trim();
    if (!email) throw new Error("Add an email address to this client profile first.");

    const key = process.env["RESEND_API_KEY"];
    const from = process.env["RESEND_FROM"] || "Nine3 Designs <hello@nine3designs.co.uk>";
    const slug = (c as Any).portal_slug || (c as Any).portal_prefs?.slug || null;
    const portalUrl = slug ? `${PORTAL_BASE}/portal/${slug}` : c.portal_token ? `${PORTAL_BASE}/portal/${c.portal_token}` : `${PORTAL_BASE}/portal`;

    if (!key) return { ok: false, configured: false, email, reason: "Email sending is not switched on yet (no email service key)." };

    const body = data.message
      ? `<p style="margin:0 0 14px">${data.message}</p>`
      : `<p style="margin:0 0 14px">There is something new on your project · take a look when you get a moment.</p>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [email], subject: data.subject, html: shell(c.name ?? "there", data.heading, body, portalUrl) }),
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`The email did not send (${res.status}). ${detail.slice(0, 160)}`);
    }

    await supabaseAdmin.from("activity_log").insert({
      client_id: data.clientId,
      actor: "studio",
      message: `Emailed ${c.name}: ${data.subject}`,
    });

    return { ok: true, configured: true, email };
  });
