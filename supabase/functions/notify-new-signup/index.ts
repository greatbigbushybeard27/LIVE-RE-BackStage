// Sends a phone alert to the directors when a new login is waiting for approval.
// Called by the new person's own phone right after they sign up. It never trusts anything
// the caller sends: the name comes from their account, it only fires once per account,
// and only for accounts that are not yet approved.
// Uses the same project secrets as backstage-push (VAPID keys, service role key).
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!url || !serviceKey || !vapidPublic || !vapidPrivate) return json({ error: "Not configured" }, 500);

  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Sign in first" }, 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  try {
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user) return json({ error: "Sign in first" }, 401);
    const user = u.user;

    // Already approved (or a director)? Nothing to alert.
    const [{ data: link }, { data: dir }] = await Promise.all([
      admin.from("backstage_crew_identity_links").select("auth_user_id")
        .eq("org_id", "regency-events").eq("auth_user_id", user.id).eq("is_active", true).limit(1),
      admin.from("regency_casual_hs_directors").select("user_id").eq("user_id", user.id).limit(1),
    ]);
    if ((link && link.length) || (dir && dir.length)) return json({ ok: true, skipped: "approved" });

    // Only ever once per account.
    const { data: ins, error: ie } = await admin.from("backstage_signup_alerts")
      .upsert({ auth_user_id: user.id }, { onConflict: "auth_user_id", ignoreDuplicates: true })
      .select("auth_user_id");
    if (ie) throw ie;
    if (!ins || !ins.length) return json({ ok: true, skipped: "already-sent" });

    const rawName = String((user.user_metadata as Record<string, unknown>)?.display_name || "").replace(/[\r\n]+/g, " ").trim();
    const name = (rawName || String(user.email || "Someone").split("@")[0]).slice(0, 60);

    const { data: dirs } = await admin.from("regency_casual_hs_directors").select("user_id");
    const ids = (dirs || []).map((d: { user_id: string }) => d.user_id);
    if (!ids.length) return json({ ok: true, sent: 0 });
    const { data: subs, error: se } = await admin.from("backstage_push_subscriptions")
      .select("id,subscription,preferences").in("user_id", ids);
    if (se) throw se;

    webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com", vapidPublic, vapidPrivate);
    let sent = 0, skipped = 0, removed = 0;
    for (const row of subs || []) {
      const prefs = (row.preferences || {}) as { categories?: Record<string, boolean> };
      if (prefs.categories && prefs.categories["newCrew"] === false) { skipped++; continue; }
      try {
        await webpush.sendNotification(row.subscription, JSON.stringify({
          title: "New crew waiting for approval",
          body: `${name} has signed up and needs approving.`,
          url: "./?approvals=1",
          tag: `newcrew-${user.id}`,
        }));
        sent++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { await admin.from("backstage_push_subscriptions").delete().eq("id", row.id); removed++; }
        else console.error("push failed", e?.statusCode || e);
      }
    }
    return json({ ok: true, sent, skipped, removed });
  } catch (e: any) {
    console.error(e);
    return json({ error: "Could not send the alert" }, 500);
  }
});
