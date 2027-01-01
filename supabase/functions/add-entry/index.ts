// Wealth OS add-entry API: POST with header x-api-key: wos_...
// Key is per-user (api_entry_keys, SHA-256 hash stored). Entry lands only in
// that user's account. Types: expense, income, daan, loan.
// Deploy: supabase functions deploy add-entry --no-verify-jwt
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server only, never client).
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
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const apiKey = req.headers.get("x-api-key") || "";
  if (!apiKey) return json({ error: "x-api-key required" }, 401);

  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data: keyRow } = await sb
    .from("api_entry_keys")
    .select("id,user_id")
    .eq("key_hash", await sha256Hex(apiKey))
    .eq("is_active", true)
    .maybeSingle();
  if (!keyRow) return json({ error: "invalid api key" }, 401);
  const userId = keyRow.user_id as string;

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "invalid json" }, 400); }
  const type = String(body.type || "");
  const date = String(body.date || "");
  const amount = Number(body.amount || 0);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(amount > 0)) {
    return json({ error: "date (YYYY-MM-DD) and amount > 0 required" }, 400);
  }
  const note = String(body.note || body.details || "");

  let table = "", row: Record<string, unknown> = {};
  if (type === "daan") {
    const t = String(body.daan_type || "deposit");
    if (!["deposit", "donation", "fee", "adjustment"].includes(t)) {
      return json({ error: "daan_type: deposit|donation|fee|adjustment" }, 400);
    }
    table = "daan_fund_entries";
    row = { user_id: userId, entry_date: date, entry_type: t, amount,
            section: String(body.section || ""), note };
  } else if (type === "loan") {
    const t = String(body.loan_type || "");
    const person = String(body.person || "").trim();
    if (!["lent", "repayment", "borrowed", "repaid"].includes(t) || !person) {
      return json({ error: "loan_type: lent|repayment|borrowed|repaid and person required" }, 400);
    }
    table = "loan_entries";
    row = { user_id: userId, person_name: person, entry_date: date,
            entry_type: t, amount, note };
  } else if (type === "expense" || type === "income") {
    table = "transactions";
    row = { user_id: userId, transaction_date: date, transaction_type: type,
            amount, description: note || String(body.category || "") };
  } else {
    return json({ error: "type: expense|income|daan|loan" }, 400);
  }

  const { data, error } = await sb.from(table).insert(row).select("id").single();
  if (error) return json({ error: error.message }, 400);
  await sb.from("api_entry_keys")
    .update({ last_used_at: new Date().toISOString() }).eq("id", keyRow.id);
  return json({ ok: true, id: data.id, type });
});
