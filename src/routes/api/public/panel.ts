import { createFileRoute } from "@tanstack/react-router";
import { canReadPanel, canWritePanel, PanelBody, validatePanel, type PanelRecord } from "@/lib/panel";
import { notify, staffEmbed } from "@/lib/notify";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/panel")({
  server: { handlers: { POST: async ({ request }) => {
    const parsed = PanelBody.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ error: "Ungültige Eingabe." }, 400);
    const body = parsed.data;
    try {
      const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
      const { data: session } = await db.from("staff_sessions").select("username,created_at").eq("token", body.token).maybeSingle();
      if (!session || Date.now() - new Date(session.created_at).getTime() > 14 * 864e5) return json({ error: "Bitte erneut anmelden." }, 401);
      const { data: account } = await db.from("staff_accounts").select("username,role").eq("username", session.username).maybeSingle();
      if (!account) return json({ error: "Zugang nicht verfügbar." }, 401);
      // Each entry has its own key, so concurrent edits to unrelated entries do not overwrite one another.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const table = () => (db as any).from("site_settings");
      const prefix = `panel:${body.kind}:`;
      if (body.action === "list") {
        if (body.kind === "ads" && account.role !== "admin") return json({ error: "Nur für Admins." }, 403);
        const { data, error } = await table().select("value").like("key", `${prefix}%`).order("updated_at", { ascending: false });
        if (error) return json({ error: "Einträge konnten nicht geladen werden." }, 500);
        const rows = (data ?? []).map((r: { value: PanelRecord }) => r.value).filter((r: PanelRecord) => canReadPanel(account.role, account.username, body.kind, r));
        return json({ records: rows });
      }
      if (!canWritePanel(account.role, body.kind, body.action, Boolean(body.id))) return json({ error: "Nur für Admins." }, 403);
      const id = body.id ?? crypto.randomUUID();
      const key = prefix + id;
      const { data: previous, error: readError } = await table().select("value").eq("key", key).maybeSingle();
      if (readError) return json({ error: "Eintrag konnte nicht geladen werden." }, 500);
      if (body.id && !previous) return json({ error: "Eintrag nicht gefunden." }, 404);
      if (body.action === "delete") {
        if (!body.id) return json({ error: "Eintrag fehlt." }, 400);
        const { error } = await table().delete().eq("key", key);
        if (error) return json({ error: "Löschen fehlgeschlagen." }, 500);
        await notify(db, "supportWebhook", staffEmbed("🗑️ Panel-Eintrag gelöscht", account.username, `${body.kind} · ${id}`));
        return json({ ok: true });
      }
      const validated = validatePanel(body.kind, body.value);
      if (!validated.success) return json({ error: validated.error.issues[0]?.message ?? "Bitte Eingaben prüfen." }, 400);
      const value = { ...validated.data };
      // Staff may open requests, but cannot set processing status or impersonate an admin reply.
      if (account.role !== "admin") {
        value.status = body.kind === "support" ? "Offen" : "Neu";
        if ("reply" in value) value.reply = "";
      }
      const now = new Date().toISOString();
      const record = { id, kind: body.kind, by: previous?.value.by ?? account.username, created: previous?.value.created ?? now, updated: now, data: value };
      const { error } = await table().upsert({ key, value: record, updated_at: now, updated_by: account.username });
      if (error) return json({ error: "Speichern fehlgeschlagen." }, 500);
      const label = { reviews: "Interne Bewertung", ads: "Werbeaktion", support: "Support-Anfrage" }[body.kind as string] ?? "Panel-Eintrag";
      const d = value as Record<string, unknown>;
      await notify(db, "supportWebhook", staffEmbed(`🛠️ ${label} ${previous ? "aktualisiert" : "erstellt"}`, account.username, String(d["title"] ?? d["subject"] ?? d["name"] ?? id) + (d["status"] ? ` · Status: ${d["status"]}` : "")));
      return json({ ok: true, record });
    } catch {
      return json({ error: "Keine Verbindung. Bitte später erneut versuchen." }, 500);
    }
  } } },
});