import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { CustomerLoyaltyBody, customerLoyaltyView } from "@/lib/loyalty";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });

export const Route = createFileRoute("/api/public/loyalty-view")({
  server: { handlers: { POST: async ({ request }) => {
    if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Anfrage nicht erlaubt." }, 403);
    if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Ungültige Anfrage." }, 415);
    const raw = await request.text();
    if (raw.length > 256) return json({ error: "Ungültige Anfrage." }, 413);
    let input: unknown;
    try { input = JSON.parse(raw); } catch { return json({ error: "Bitte Kartencode prüfen." }, 400); }
    const parsed = CustomerLoyaltyBody.safeParse(input);
    if (!parsed.success) return json({ error: "Bitte den 32-stelligen Kartencode prüfen." }, 400);
    try {
      const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
      if (!url || !key) return json({ error: "Treuekarten sind gerade nicht erreichbar." }, 503);
      const db = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        } },
      });
      const { data, error } = await db.rpc("customer_loyalty_view", { _code: parsed.data.code });
      if (error) return json({ error: "Treuekarten sind gerade nicht erreichbar." }, 503);
      const card = data?.[0];
      return card ? json({ card: customerLoyaltyView(card) }) : json({ error: "Keine Karte zu diesem Code gefunden. Bitte frag unser Team." }, 404);
    } catch { return json({ error: "Keine Verbindung. Bitte erneut versuchen." }, 503); }
  } } },
});