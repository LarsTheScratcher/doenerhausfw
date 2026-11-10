import { createFileRoute } from "@tanstack/react-router";
import {
  RECRUIT_KEY,
  RecruitPost,
  activeCampaigns,
  adEmbed,
  applyEmbed,
  mergeRecruit,
  publicRecruit,
  sendHook,
  verifySubmission,
  reviewEmbed,
  REVIEW_PREFIX,
  orderEmbed,
} from "@/lib/recruit";

// GET  -> öffentliche Banner-/Bewerbungs-Konfiguration (ohne Webhook-URLs)
// POST -> apply | adrequest (öffentlich, Webhook wird serverseitig angesprochen)
//         load | save | test (nur Admin-Sitzung)
const SESSION_DAYS = 14;
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } });

// Einfaches Limit pro IP (best effort, pro Server-Instanz): 3 Absendungen je 10 Minuten.
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (list.length >= 3) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

async function readConfig(db: Db) {
  const { data } = await db.from("site_settings").select("value").eq("key", RECRUIT_KEY).maybeSingle();
  return mergeRecruit(data?.value);
}

async function readCampaigns(db: Db) {
  const { data } = await db.from("site_settings").select("value").like("key", "panel:ads:%").order("updated_at", { ascending: false });
  return activeCampaigns(data ?? []);
}

async function adminFrom(db: Db, token: string) {
  const { data: s } = await db.from("staff_sessions").select("username,created_at").eq("token", token).maybeSingle();
  if (!s) return null;
  const age = Date.now() - new Date(s.created_at).getTime();
  if (!Number.isFinite(age) || age < 0 || age > SESSION_DAYS * 864e5) return null;
  const { data: a } = await db.from("staff_accounts").select("username,role").eq("username", s.username).maybeSingle();
  return a && a.role === "admin" ? a : null;
}

export const Route = createFileRoute("/api/public/recruit")({
  server: {
    handlers: {
      GET: async () => {
        const submissionToken = Array.from(crypto.getRandomValues(new Uint8Array(32)), v => v.toString(16).padStart(2, "0")).join("");
        const publicJson = (value: ReturnType<typeof publicRecruit>) => Response.json({ ...value, submissionToken }, { headers: { "cache-control": "no-store", "set-cookie": `recruit_form=${submissionToken}; Path=/api/public/recruit; HttpOnly; SameSite=Strict; Max-Age=3600` } });
        try {
          const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
          const [cfg, camps] = await Promise.all([readConfig(db), readCampaigns(db)]);
          return publicJson(publicRecruit(cfg, camps));
        } catch {
          return publicJson(publicRecruit(mergeRecruit(null), []));
        }
      },
      POST: async ({ request }) => {
        if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Ungültige Anfrage." }, 415);
        const raw = await request.text();
        if (raw.length > 16000) return json({ error: "Anfrage zu groß." }, 413);
        let input: unknown;
        try { input = JSON.parse(raw); } catch { return json({ error: "Ungültige Anfrage." }, 400); }
        const parsed = RecruitPost.safeParse(input);
        if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Bitte alle Pflichtfelder ausfüllen." }, 400);
        const b = parsed.data;
        try {
          const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

          if (b.action === "apply" || b.action === "adrequest" || b.action === "review" || b.action === "order") {
            if (!verifySubmission(request, b.submissionToken)) return json({ error: "Bitte das Formular neu öffnen." }, 403);
            // Bot-Schutz: Honeypot gefüllt oder Formular unrealistisch schnell abgeschickt -> still "ok".
            if (b.hp || (typeof b.t === "number" && b.t < 2500)) return json({ ok: true });
            const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";
            if (limited(ip)) return json({ error: "Zu viele Absendungen. Bitte später erneut versuchen." }, 429);
            const cfg = await readConfig(db);
            if (b.action === "order") {
              if (b.type === "Lieferung" && !b.address) return json({ error: "Bitte geben Sie die Lieferadresse an." }, 400);
              if (!cfg.orderWebhook) return json({ error: "Die Bestellung ist noch nicht eingerichtet." }, 503);
              const ok = await sendHook(cfg.orderWebhook, orderEmbed(b));
              return ok ? json({ ok: true }) : json({ error: "Senden fehlgeschlagen." }, 502);
            }
            if (b.action === "review") {
              const id = crypto.randomUUID();
              const rev = { id, name: b.name.trim(), rating: b.rating, text: b.text.trim(), created_at: new Date().toISOString() };
              const { error } = await db.from("site_settings").upsert({ key: REVIEW_PREFIX + id, value: rev, updated_at: rev.created_at, updated_by: "kunde" });
              if (error) return json({ error: "Bewertung konnte nicht gespeichert werden." }, 500);
              if (cfg.reviewWebhook) await sendHook(cfg.reviewWebhook, reviewEmbed(b));
              return json({ ok: true, review: { name: rev.name, rating: rev.rating, text: rev.text, date: rev.created_at.slice(0, 10) } });
            }
            if (b.action === "apply") {
              if (!cfg.applyOpen) return json({ error: "Aktuell nehmen wir keine Bewerbungen an." }, 403);
              if (!cfg.positions.some((p) => p.title === b.position)) return json({ error: "Diese Stelle ist nicht mehr verfügbar." }, 400);
              if (!cfg.applyWebhook) return json({ error: "Bewerbungen sind noch nicht eingerichtet." }, 503);
              const ok = await sendHook(cfg.applyWebhook, applyEmbed(b));
              return ok ? json({ ok: true }) : json({ error: "Senden fehlgeschlagen. Bitte später erneut versuchen." }, 502);
            }
            if (!cfg.adWebhook) return json({ error: "Anfragen sind noch nicht eingerichtet." }, 503);
            const ok = await sendHook(cfg.adWebhook, adEmbed(b));
            return ok ? json({ ok: true }) : json({ error: "Senden fehlgeschlagen. Bitte später erneut versuchen." }, 502);
          }

          // Ab hier: nur Admin
          const admin = await adminFrom(db, b.token);
          if (!admin) return json({ error: "Nur für Admins." }, 403);

          if (b.action === "reviews") {
            const { data } = await db.from("site_settings").select("value").like("key", REVIEW_PREFIX + "%").order("updated_at", { ascending: false }).limit(500);
            return json({ reviews: (data ?? []).map((r: { value: unknown }) => r.value) });
          }
          if (b.action === "reviewset" || b.action === "reviewdel") {
            const key = REVIEW_PREFIX + b.id;
            if (b.action === "reviewdel") {
              const { error } = await db.from("site_settings").delete().eq("key", key);
              return error ? json({ error: "Löschen fehlgeschlagen." }, 500) : json({ ok: true });
            }
            const { data } = await db.from("site_settings").select("value,updated_at").eq("key", key).maybeSingle();
            if (!data) return json({ error: "Bewertung nicht gefunden." }, 404);
            const { error } = await db.from("site_settings").update({ value: { ...(data.value as Record<string, unknown>), hidden: b.hidden }, updated_by: admin.username }).eq("key", key);
            return error ? json({ error: "Speichern fehlgeschlagen." }, 500) : json({ ok: true });
          }

          if (b.action === "load") return json({ config: await readConfig(db) });

          if (b.action === "save") {
            const now = new Date().toISOString();
            const { error } = await db
              .from("site_settings")
              .upsert({ key: RECRUIT_KEY, value: b.config, updated_at: now, updated_by: admin.username });
            return error ? json({ error: "Speichern fehlgeschlagen." }, 500) : json({ ok: true });
          }

          // test
          const cfg = await readConfig(db);
          const map = { review: cfg.reviewWebhook, apply: cfg.applyWebhook, ad: cfg.adWebhook, order: cfg.orderWebhook, voucher: cfg.voucherWebhook, loyalty: cfg.loyaltyWebhook, support: cfg.supportWebhook, login: cfg.loginWebhook };
          const names = { review: "Kundenbewertungen", apply: "Bewerbungen", ad: "Werbe-Anfragen", order: "Großbestellungen", voucher: "Gutscheine", loyalty: "Treuekarte", support: "Support & Panel", login: "Mitarbeiter-Anmeldungen" };
          const url = map[b.which];
          if (!url) return json({ error: "Bitte zuerst eine Webhook-URL speichern." }, 400);
          const ok = await sendHook(url, {
            author: { name: "DÖNER HAUS FALKENWALDE · System" },
            title: "✅ Verbindung steht · " + names[b.which],
            description: "```diff\n+ Webhook erfolgreich verbunden\n```",
            color: 0x2ecc71,
            footer: { text: "Getestet von " + admin.username },
            timestamp: new Date().toISOString(),
          });
          return ok ? json({ ok: true }) : json({ error: "Discord hat die Nachricht abgelehnt. Bitte URL prüfen." }, 502);
        } catch {
          return json({ error: "Keine Verbindung. Bitte später erneut versuchen." }, 500);
        }
      },
    },
  },
});
