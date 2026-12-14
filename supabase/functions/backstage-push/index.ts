// Backstage V71.59 push dispatcher.
// Deploy as the Supabase Edge Function named backstage-push.
// Required secrets: PUSH_DISPATCH_SECRET, SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  const dispatchSecret = Deno.env.get("PUSH_DISPATCH_SECRET") || "";
  if (!dispatchSecret || req.headers.get("x-push-secret") !== dispatchSecret) {
    return new Response("Unauthorized", { status: 401, headers: cors });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com";
  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey) {
    return new Response("Push function secrets are not fully configured", { status: 500, headers: cors });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

  try {
    const body = await req.json();
    const userIds = Array.isArray(body.user_ids) ? body.user_ids.filter((v: unknown) => typeof v === "string") : [];
    const category = String(body.category || "announcements");
    const title = String(body.title || "").slice(0, 100);
    const message = String(body.body || "").slice(0, 240);
    if (!userIds.length || !title || !message) {
      return new Response(JSON.stringify({ error: "user_ids, title and body are required" }), {
        status: 400, headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const { data: rows, error } = await admin
      .from("backstage_push_subscriptions")
      .select("id,user_id,subscription,preferences")
      .in("user_id", userIds);
    if (error) throw error;

    let sent = 0, skipped = 0, removed = 0;
    for (const row of rows || []) {
      const prefs = row.preferences || {};
      if (prefs.categories && prefs.categories[category] === false) { skipped++; continue; }
      try {
        await webpush.sendNotification(row.subscription, JSON.stringify({
          title, body: message, url: typeof body.url === "string" ? body.url : "./",
          tag: typeof body.tag === "string" ? body.tag : `${category}-${Date.now()}`,
        }));
        sent++;
      } catch (error: any) {
        if (error?.statusCode === 404 || error?.statusCode === 410) {
          await admin.from("backstage_push_subscriptions").delete().eq("id", row.id);
          removed++;
        } else {
          console.error("Push send failed", error);
        }
      }
    }
    return new Response(JSON.stringify({ sent, skipped, removed }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error(error);
    return new Response(JSON.stringify({ error: String(error?.message || error) }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
