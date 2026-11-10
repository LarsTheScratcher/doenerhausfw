import { createFileRoute } from "@tanstack/react-router";
import { canUseVoucherAction, newVoucherCode, validStaffSession, VoucherBody, voucherAvailable, voucherToday } from "@/lib/vouchers";
import { maskCode, notify, staffEmbed } from "@/lib/notify";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/vouchers")({
  server: { handlers: { POST: async ({ request }) => {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return json({ error: "Anfrage nicht erlaubt." }, 403);
    if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Ungültige Anfrage." }, 415);
    const raw = await request.text();
    if (raw.length > 4096) return json({ error: "Anfrage zu groß." }, 413);
    let input: unknown;
    try { input = JSON.parse(raw); } catch { return json({ error: "Ungültige Anfrage." }, 400); }
    const parsed = VoucherBody.safeParse(input);
    if (!parsed.success) return json({ error: "Bitte Betrag, Code und Datum prüfen." }, 400);
    const body = parsed.data;
    try {
      // Only privileged access can validate the existing custom staff sessions.
      // No voucher queries run before verifying the session and current account role.
      const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
      const { data: session } = await db.from("staff_sessions").select("username,created_at").eq("token", body.token).maybeSingle();
      if (!session || !validStaffSession(session.created_at)) return json({ error: "Bitte erneut anmelden." }, 401);
      const { data: account } = await db.from("staff_accounts").select("username,role").eq("username", session.username).maybeSingle();
      if (!account) return json({ error: "Zugang nicht verfügbar." }, 401);
      if (!canUseVoucherAction(account.role, body.action)) return json({ error: "Nur für Admins." }, 403);
      const today = voucherToday();
      if (body.action === "list") {
        const { data, error } = await db.from("staff_vouchers").select("*").order("created_at", { ascending: false }).limit(1000);
        return error ? json({ error: "Gutscheine konnten nicht geladen werden." }, 500) : json({ vouchers: data ?? [], today });
      }
      if (body.action === "create") {
        if (body.expiresOn && body.expiresOn < today) return json({ error: "Das Ablaufdatum liegt in der Vergangenheit." }, 400);
        const { data, error } = await db.from("staff_vouchers").insert({ code: newVoucherCode(), amount_cents: body.amountCents, note: body.note, expires_on: body.expiresOn, created_by: account.username }).select("*").single();
        if (error) return json({ error: "Gutschein konnte nicht erstellt werden." }, 500);
        await notify(db, "voucherWebhook", staffEmbed("🎟️ Gutschein erstellt", account.username, `${maskCode(data.code)} · ${(data.amount_cents / 100).toFixed(2).replace(".", ",")} €` + (data.expires_on ? ` · gültig bis ${data.expires_on}` : "")));
        return json({ voucher: data });
      }
      if (body.action === "cancel") {
        const { data, error } = await db.from("staff_vouchers").update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancelled_by: account.username }).eq("id", body.id).eq("status", "active").select("*").maybeSingle();
        if (error) return json({ error: "Sperren fehlgeschlagen." }, 500);
        if (!data) return json({ error: "Gutschein ist bereits eingelöst oder gesperrt." }, 409);
        await notify(db, "voucherWebhook", staffEmbed("⛔ Gutschein gesperrt", account.username, `${maskCode(data.code)} · ${(data.amount_cents / 100).toFixed(2).replace(".", ",")} €`));
        return json({ voucher: data });
      }
      const { data: voucher, error } = await db.from("staff_vouchers").select("*").eq("code", body.code).maybeSingle();
      if (error) return json({ error: "Prüfung fehlgeschlagen." }, 500);
      if (!voucher) return json({ error: "Gutschein nicht gefunden." }, 404);
      if (!voucherAvailable(voucher, today)) return json({ error: voucher.status === "redeemed" ? "Gutschein wurde bereits eingelöst." : voucher.status === "cancelled" ? "Gutschein ist gesperrt." : "Gutschein ist abgelaufen." }, 409);
      if (body.action === "check") return json({ voucher });
      // Conditional UPDATE is atomic: simultaneous attempts can only redeem once.
      const { data: redeemed, error: redeemError } = await db.from("staff_vouchers").update({ status: "redeemed", redeemed_at: new Date().toISOString(), redeemed_by: account.username }).eq("id", voucher.id).eq("status", "active").or(`expires_on.is.null,expires_on.gte.${today}`).select("*").maybeSingle();
      if (redeemError) return json({ error: "Einlösen fehlgeschlagen." }, 500);
      if (!redeemed) return json({ error: "Gutschein ist nicht mehr verfügbar." }, 409);
      await notify(db, "voucherWebhook", staffEmbed("✅ Gutschein eingelöst", account.username, `${maskCode(redeemed.code)} · ${(redeemed.amount_cents / 100).toFixed(2).replace(".", ",")} €`));
      return json({ voucher: redeemed });
    } catch {
      return json({ error: "Keine Verbindung. Bitte erneut versuchen." }, 500);
    }
  } } },
});