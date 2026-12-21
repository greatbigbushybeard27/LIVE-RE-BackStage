// Receives quote PDFs from the dedicated Gmail account (sent by a Google Apps Script there).
// Auth: a secret that only the Gmail script knows. Only its SHA-256 hash is stored (backstage_inbox_settings).
// Only PDFs from approved senders are kept. Each PDF is stored privately and a director gets a phone alert.
// Reading the quote happens later, on a director's phone, when they open it from the Quotes inbox.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MAX_BYTES = 10 * 1024 * 1024;

async function sha256Hex(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function emailOf(from: string) {
  const m = from.match(/<([^>]+)>/); return (m ? m[1] : from).trim().toLowerCase();
}
function nameOf(from: string) {
  const m = from.match(/^\s*"?([^"<]+?)"?\s*</); return (m ? m[1] : emailOf(from).split("@")[0]).replace(/[\r\n]+/g, " ").trim().slice(0, 60);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return json({ error: "Not configured" }, 500);
  const admin = createClient(url, key, { auth: { persistSession: false } });
  try {
    const body = await req.json();
    const token = String(body.token || "");
    if (token.length < 32) return json({ error: "Unauthorized" }, 401);
    const { data: st } = await admin.from("backstage_inbox_settings").select("token_hash,allowed_senders").eq("org_id", "regency-events").maybeSingle();
    if (!st?.token_hash || !safeEqual(await sha256Hex(token), st.token_hash)) return json({ error: "Unauthorized" }, 401);

    const from = String(body.from || "").slice(0, 300), addr = emailOf(from);
    const allowed: string[] = st.allowed_senders || [];
    const domain = "@" + addr.split("@")[1];
    if (!allowed.length || !(allowed.includes(addr) || allowed.includes(domain))) return json({ ok: false, skipped: "sender-not-allowed" }, 403);

    const filename = String(body.filename || "quote.pdf").replace(/[^\w.\- ()]/g, "_").slice(0, 120);
    const messageId = String(body.messageId || "").slice(0, 200);
    if (!messageId) return json({ error: "messageId required" }, 400);
    const b64 = String(body.pdfBase64 || "");
    if (!b64 || b64.length > Math.ceil(MAX_BYTES * 4 / 3) + 16) return json({ error: "PDF missing or too large" }, 413);
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (bytes.length > MAX_BYTES) return json({ error: "PDF too large" }, 413);
    if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return json({ ok: false, skipped: "not-a-pdf" }, 415);

    const { data: dup } = await admin.from("backstage_quote_inbox").select("id").eq("message_id", messageId).eq("filename", filename).maybeSingle();
    if (dup) return json({ ok: true, skipped: "already-received" });

    const path = `inbox/${crypto.randomUUID()}.pdf`;
    const up = await admin.storage.from("quote-inbox").upload(path, bytes, { contentType: "application/pdf", upsert: false });
    if (up.error) throw up.error;
    const { error: ie } = await admin.from("backstage_quote_inbox").insert({
      from_email: addr, subject: String(body.subject || "").slice(0, 300), filename, storage_path: path, message_id: messageId,
    });
    if (ie) { await admin.storage.from("quote-inbox").remove([path]); if ((ie as any).code === "23505") return json({ ok: true, skipped: "already-received" }); throw ie; }

    // Phone alert to directors (best effort)
    let sent = 0;
    try {
      const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY");
      if (pub && priv) {
        webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com", pub, priv);
        const { data: dirs } = await admin.from("regency_casual_hs_directors").select("user_id");
        const ids = (dirs || []).map((d: { user_id: string }) => d.user_id);
        const { data: subs } = ids.length ? await admin.from("backstage_push_subscriptions").select("id,subscription,preferences").in("user_id", ids) : { data: [] };
        for (const row of subs || []) {
          const prefs = (row.preferences || {}) as { categories?: Record<string, boolean> };
          if (prefs.categories && prefs.categories["newQuote"] === false) continue;
          try {
            await webpush.sendNotification(row.subscription, JSON.stringify({ title: "New quote received", body: `${filename} from ${nameOf(from)} is ready to turn into a booking.`, url: "./?inbox=1", tag: `quote-${path}` }));
            sent++;
          } catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from("backstage_push_subscriptions").delete().eq("id", row.id); }
        }
      }
    } catch (e) { console.error("alert failed", e); }
    return json({ ok: true, stored: true, alerted: sent });
  } catch (e) {
    console.error(e);
    return json({ error: "Could not store the quote" }, 500);
  }
});
