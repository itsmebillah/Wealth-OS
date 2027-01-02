// Wealth OS AI entry: per-user AI token diye sob entry.
// POST /functions/v1/ai-entry   header: x-ai-token: wos_ai_...
//   body: {"type":"expense|income|...|daan|loan|share_buy|share_sell|
//           share_dividend|share_price", ...}  (docs/AI_TOKEN.md)
// GET  /functions/v1/ai-entry?action=profile|accounts|positions (read scope)
// Token hash DB-te verify hoy (ai_token_entry/ai_token_read RPC,
// service_role only). Entry shudhu token owner-er account-e jay.
// Deploy: supabase functions deploy ai-entry --no-verify-jwt
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server only).
import { createClient } from "jsr:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const auth = req.headers.get("authorization") || "";
  const query = new URL(req.url).searchParams;
  // Link mode: chat AIs cannot send headers, so GET may carry ?token=.
  const token = req.headers.get("x-ai-token") ||
    (req.method === "GET" ? query.get("token") : null) ||
    (auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "");
  if (!token) return json({ error: "x-ai-token required" }, 401);

  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const hash = await sha256Hex(token);

  // Link previews and prefetches must never create an entry.
  const preview = /prefetch|preview/i.test(req.headers.get("sec-purpose") || req.headers.get("purpose") || "") ||
    /WhatsApp|facebookexternalhit|TelegramBot|Slackbot|Twitterbot|Discordbot|SkypeUriPreview/i
      .test(req.headers.get("user-agent") || "");

  if (req.method === "GET" && !query.has("type")) {
    const action = query.get("action") || "profile";
    if (action === "report" || action === "transactions") {
      const { data, error } = await sb.rpc("ai_token_manage", {
        p_token_hash: hash,
        p: { type: action, month: query.get("month"), from: query.get("from") },
      });
      return error ? json({ error: error.message }, 400) : json(data);
    }
    const { data, error } = await sb.rpc("ai_token_read", {
      p_token_hash: hash,
      p_action: action,
    });
    if (error) return json({ error: error.message }, 401);
    return json({ ok: true, action, data });
  }
  if (req.method !== "POST" && req.method !== "GET") return json({ error: "GET or POST only" }, 405);

  let body: Record<string, unknown>;
  if (req.method === "GET") {
    if (preview) return json({ ok: false, message: "Preview only. Nothing was saved." });
    body = Object.fromEntries([...query].filter(([key]) => key !== "token"));
    // Same link = same entry. "ref" tells apart two identical real entries.
    body.idempotency_key = "link-" + await sha256Hex(
      JSON.stringify(Object.entries(body).sort()));
  } else {
    try { body = await req.json(); } catch { return json({ error: "invalid json" }, 400); }
  }
  const { data, error } = await sb.rpc(
    ["new_account", "new_category", "edit", "sip_new", "sip_pay"].includes(String(body.type))
      ? "ai_token_manage" : "ai_token_entry", {
    p_token_hash: hash,
    p: body,
  });
  if (error) {
    const status = /invalid or expired|scope missing/.test(error.message) ? 401 : 400;
    return json({ error: error.message }, status);
  }
  return json(data);
});
