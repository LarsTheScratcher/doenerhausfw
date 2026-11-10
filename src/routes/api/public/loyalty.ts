import { createFileRoute } from "@tanstack/react-router";
import { canUseLoyaltyAction, LOYALTY_MAX, LoyaltyBody } from "@/lib/loyalty";
import { validStaffSession } from "@/lib/vouchers";
import { notify, staffEmbed } from "@/lib/notify";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/loyalty")({
  server: { handlers: { POST: async ({ request }) => {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return json({ error: "Anfrage nicht erlaubt." }, 403);
    if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Ungültige Anfrage." }, 415);
    const raw = await request.text();
    if (raw.length > 2048) return json({ error: "Anfrage zu groß." }, 413);
    let input: unknown;
    try { input = JSON.parse(raw); } catch { return json({ error: "Ungültige Anfrage." }, 400); }
    const parsed = LoyaltyBody.safeParse(input);
    if (!parsed.success) return json({ error: "Bitte Discord-Namen prüfen." }, 400);
    const body = parsed.data;
    try {
      const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
      const { data: session } = await db.from("staff_sessions").select("username,created_at").eq("token", body.token).maybeSingle();
      if (!session || !validStaffSession(session.created_at)) return json({ error: "Bitte erneut anmelden." }, 401);
      const { data: account } = await db.from("staff_accounts").select("username,role").eq("username", session.username).maybeSingle();
      if (!account) return json({ error: "Zugang nicht verfügbar." }, 401);
      if (!canUseLoyaltyAction(account.role, body.action)) return json({ error: "Nur für Admins." }, 403);
      const cards = () => db.from("staff_loyalty_cards");
      if (body.action === "list") {
        const { data, error } = await cards().select("*").order("updated_at", { ascending: false }).limit(1000);
        return error ? json({ error: "Karten konnten nicht geladen werden." }, 500) : json({ cards: data ?? [] });
      }
      if (body.action === "delete") {
        const { data, error } = await cards().delete().eq("id", body.id).select("discord_name").maybeSingle();
        if (error) return json({ error: "Löschen fehlgeschlagen." }, 500);
        if (data) await notify(db, "loyaltyWebhook", staffEmbed("🗑️ Treuekarte gelöscht", account.username, data.discord_name));
        return json({ ok: true });
      }
      const name = body.name;
      if (body.action === "get") {
        const { data, error } = await cards().select("*").ilike("discord_name", name.replace(/[\\%_]/g, "\\$&")).maybeSingle();
        if (error) return json({ error: "Karte konnte nicht geladen werden." }, 500);
        return json({ card: data ?? { id: null, discord_name: name, stamps: 0, free_redeemed: 0 } });
      }
      if (body.action === "stamp") {
        // Atomic upsert in the database: +1 only while below the maximum.
        const { data, error } = await db.rpc("loyalty_stamp", { _name: name, _by: account.username });
        if (error) return json({ error: "Stempel konnte nicht vergeben werden." }, 500);
        const card = Array.isArray(data) ? data[0] : data;
        if (!card || !card.id) return json({ error: `Karte ist voll (${LOYALTY_MAX}/${LOYALTY_MAX}). Bitte zuerst den Gratis-Döner einlösen.` }, 409);
        await notify(db, "loyaltyWebhook", staffEmbed("🥙 Stempel vergeben", account.username, `${card.discord_name} · ${card.stamps}/${LOYALTY_MAX} Stempel`));
        return json({ card });
      }
      // redeem_free: conditional update only succeeds when exactly full.
      const { data: current } = await cards().select("id,free_redeemed").ilike("discord_name", name.replace(/[\\%_]/g, "\\$&")).maybeSingle();
      if (!current) return json({ error: "Für diesen Namen gibt es noch keine Karte." }, 404);
      const { data: card, error } = await cards().update({ stamps: 0, free_redeemed: current.free_redeemed + 1, updated_at: new Date().toISOString(), updated_by: account.username }).eq("id", current.id).eq("stamps", LOYALTY_MAX).eq("free_redeemed", current.free_redeemed).select("*").maybeSingle();
      if (error) return json({ error: "Einlösen fehlgeschlagen." }, 500);
      if (!card) return json({ error: `Gratis-Döner erst ab ${LOYALTY_MAX} Stempeln.` }, 409);
      await notify(db, "loyaltyWebhook", staffEmbed("🎁 Gratis-Döner eingelöst", account.username, `${card.discord_name} · insgesamt ${card.free_redeemed}× eingelöst`));
      return json({ card });
    } catch {
      return json({ error: "Keine Verbindung. Bitte erneut versuchen." }, 500);
    }
  } } },
});
