import { z } from "zod";

// Gemeinsame Typen/Helfer für Bewerbungsmenü, Werbebanner und die Einstellungen im Mitarbeiterpanel.
// Die Konfiguration liegt unter dem site_settings-Key "recruit". Webhook-URLs verlassen den Server nie
// in Richtung Besucher: die öffentliche Ausgabe (publicRecruit) enthält sie nicht.

export const RECRUIT_KEY = "recruit";

export const DISCORD_WEBHOOK = /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const hook = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === "" || DISCORD_WEBHOOK.test(v), "Ungültige Discord-Webhook-URL.");

const Position = z.object({
  title: z.string().trim().min(1).max(60),
  desc: z.string().trim().max(160).default(""),
  icon: z.string().trim().max(4).default("🥙"),
});

export const RecruitConfig = z.object({
  reviewWebhook: hook.default(""),
  orderWebhook: hook.default(""),
  voucherWebhook: hook.default(""),
  loyaltyWebhook: hook.default(""),
  supportWebhook: hook.default(""),
  loginWebhook: hook.default(""),
  applyOpen: z.boolean(),
  applyWebhook: hook,
  positions: z.array(Position).min(1, "Mindestens eine Stelle angeben.").max(8),
  welcome: z.string().trim().max(240),
  adWebhook: hook,
  bannerOn: z.boolean(),
  bannerTitle: z.string().trim().min(1).max(80),
  bannerText: z.string().trim().max(220),
  bannerCta: z.string().trim().min(1).max(30),
  showCampaigns: z.boolean(),
});
export type RecruitConfigT = z.infer<typeof RecruitConfig>;

export const RECRUIT_DEFAULTS: RecruitConfigT = {
  reviewWebhook: "",
  orderWebhook: "",
  voucherWebhook: "",
  loyaltyWebhook: "",
  supportWebhook: "",
  loginWebhook: "",
  applyOpen: true,
  applyWebhook: "",
  positions: [
    { title: "Dönermann", desc: "Spieß, Theke, Gäste – das Herz vom Laden.", icon: "🥙" },
    { title: "Praktikant", desc: "Reinschnuppern und von Grund auf lernen.", icon: "🌱" },
    { title: "Kebab-Kurier", desc: "Bestellungen heiß und pünktlich ausliefern.", icon: "🛵" },
  ],
  welcome: "Du willst Teil vom Team werden? In wenigen Schritten bist du dabei.",
  adWebhook: "",
  bannerOn: true,
  bannerTitle: "Wir suchen Verstärkung!",
  bannerText: "Starte bei uns im Team – bewirb dich in 2 Minuten.",
  bannerCta: "Jetzt bewerben",
  showCampaigns: true,
};

export function mergeRecruit(raw: unknown): RecruitConfigT {
  const p = RecruitConfig.safeParse({ ...RECRUIT_DEFAULTS, ...(raw && typeof raw === "object" ? raw : {}) });
  return p.success ? p.data : RECRUIT_DEFAULTS;
}

export type Campaign = { id: string; title: string; text: string };

/** Nur das, was Besucher sehen dürfen – ohne Webhook-URLs. */
export function publicRecruit(cfg: RecruitConfigT, campaigns: Campaign[]) {
  return {
    reviewEnabled: true,
    applyOpen: cfg.applyOpen,
    applyEnabled: cfg.applyOpen && cfg.applyWebhook !== "",
    requestEnabled: cfg.adWebhook !== "",
    orderEnabled: cfg.orderWebhook !== "",
    positions: cfg.positions,
    welcome: cfg.welcome,
    banner: {
      on: cfg.bannerOn,
      title: cfg.bannerTitle,
      text: cfg.bannerText,
      cta: cfg.bannerCta,
    },
    campaigns: cfg.showCampaigns ? campaigns : [],
  };
}

const text = (max: number) => z.string().trim().min(1).max(max);
const opt = (max: number) => z.string().trim().max(max).default("");

export const ApplyBody = z.object({
  action: z.literal("apply"),
  submissionToken: z.string().length(64),
  position: text(60),
  name: text(80),
  discord: text(40),
  phone: text(40),
  age: z.coerce.number().int().min(14).max(99),
  experience: opt(600),
  motivation: text(1000),
  start: opt(60),
  hours: opt(60),
  hp: z.string().max(100).optional(),
  t: z.number().optional(),
});

export const AdRequestBody = z.object({
  action: z.literal("adrequest"),
  submissionToken: z.string().length(64),
  subject: opt(100),
  name: text(80),
  discord: opt(40),
  contact: text(80),
  message: text(1000),
  hp: z.string().max(100).optional(),
  t: z.number().optional(),
});

export const SaveBody = z.object({ action: z.literal("save"), token: z.string().max(100), config: RecruitConfig });
export const LoadBody = z.object({ action: z.literal("load"), token: z.string().max(100) });
export const TestBody = z.object({
  action: z.literal("test"),
  token: z.string().max(100),
  which: z.enum(["apply", "ad", "review", "order", "voucher", "loyalty", "support", "login"]),
});

export const CustomerReviewBody = z.object({
  action: z.literal("review"),
  submissionToken: z.string().length(64),
  name: text(80),
  rating: z.number().int().min(1).max(5),
  text: text(1000),
  hp: z.string().max(100).optional(),
  t: z.number().optional(),
});

export function reviewEmbed(b: z.infer<typeof CustomerReviewBody>) {
  return {
    title: "⭐ Neue Kundenbewertung",
    author: { name: "Döner Haus Falkenwalde" },
    description: clip(b.text, 1000),
    fields: [
      { name: "Name", value: clip(b.name, 80), inline: true },
      { name: "Bewertung", value: "★".repeat(b.rating) + "☆".repeat(5 - b.rating) + ` (${b.rating}/5)`, inline: true },
    ],
    timestamp: new Date().toISOString(),
  };
}

export const REVIEW_PREFIX = "review:";
export type StoredReview = { id: string; name: string; rating: number; text: string; created_at: string; hidden?: boolean };
export const ReviewListBody = z.object({ action: z.literal("reviews"), token: z.string().max(100) });
export const ReviewSetBody = z.object({ action: z.literal("reviewset"), token: z.string().max(100), id: z.string().uuid(), hidden: z.boolean() });
export const ReviewDelBody = z.object({ action: z.literal("reviewdel"), token: z.string().max(100), id: z.string().uuid() });

/** Startseite: nur sichtbare Bewertungen mit mindestens 4 Sternen, neueste zuerst, max. 6. */
export function featuredReviews(rows: { value: unknown }[], max = 6) {
  return rows
    .map((r) => r.value as StoredReview)
    .filter((r) => r && typeof r.rating === "number" && r.rating >= 4 && !r.hidden)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, max)
    .map(({ name, rating, text, created_at }) => ({ name, rating, text, date: created_at.slice(0, 10) }));
}

export const OrderBody = z.object({
  action: z.literal("order"),
  submissionToken: z.string().length(64),
  lines: z.array(z.string().trim().min(1).max(120)).min(1).max(40),
  total: z.string().trim().min(1).max(30),
  type: z.enum(["Abholung", "Lieferung"]),
  date: text(60),
  name: text(80),
  discord: text(40),
  phone: text(40),
  address: opt(150),
  note: opt(500),
  hp: z.string().max(100).optional(),
  t: z.number().optional(),
});

export function orderEmbed(b: z.infer<typeof OrderBody>) {
  const f = [
    { name: "💶 Gesamtsumme", value: clip(b.total, 30), inline: true },
    { name: "🚚 Art", value: b.type, inline: true },
    { name: "🗓️ Wunschtermin", value: clip(b.date, 60), inline: false },
    { name: "👤 Kunde", value: clip(b.name, 80), inline: true },
    { name: "💬 Discord", value: clip(b.discord, 40), inline: true },
    { name: "📞 Telefon", value: clip(b.phone, 40), inline: true },
  ];
  if (b.type === "Lieferung" && b.address) f.push({ name: "📍 Lieferadresse", value: clip(b.address, 150), inline: false });
  if (b.note) f.push({ name: "📝 Anmerkung", value: clip(b.note, 500), inline: false });
  return { title: "🥙 Neue Großbestellung", description: b.lines.map((l) => clip(l, 120)).join("\n").slice(0, 3000), color: 0xa3202b, fields: f, footer: { text: "HDK · Großbestellung" }, timestamp: new Date().toISOString() };
}

export const RecruitPost = z.discriminatedUnion("action", [OrderBody, ApplyBody, AdRequestBody, CustomerReviewBody, SaveBody, LoadBody, TestBody, ReviewListBody, ReviewSetBody, ReviewDelBody]);

/** Aktive Werbeaktionen aus dem Panel (panel:ads:*), nur im Zeitraum und mit Status "Aktiv". */
export function activeCampaigns(rows: { value: { id: string; data: Record<string, unknown> } }[]): Campaign[] {
  const today = new Date().toISOString().slice(0, 10);
  return rows
    .map((r) => ({ id: r.value.id, ...(r.value.data as { title?: string; text?: string; start?: string; end?: string; status?: string }) }))
    .filter((c) => c.status === "Aktiv" && c.title && (!c.start || c.start <= today) && (!c.end || c.end >= today))
    .slice(0, 5)
    .map((c) => ({ id: c.id, title: String(c.title), text: String(c.text ?? "").slice(0, 220) }));
}

const clip = (t: unknown, n: number) => String(t ?? "").replace(/`/g, "ʼ").slice(0, n);

export function applyEmbed(b: z.infer<typeof ApplyBody>) {
  const f = [
    { name: "🎯 Stelle", value: clip(b.position, 60), inline: true },
    { name: "🎂 Alter", value: String(b.age), inline: true },
    { name: "💬 Discord", value: clip(b.discord, 40), inline: true },
    { name: "📞 Telefon", value: clip(b.phone, 40), inline: true },
  ];
  if (b.start) f.push({ name: "🗓️ Frühester Start", value: clip(b.start, 60), inline: true });
  if (b.hours) f.push({ name: "⏱️ Verfügbarkeit", value: clip(b.hours, 60), inline: true });
  if (b.experience) f.push({ name: "🧰 Erfahrung", value: "```\n" + clip(b.experience, 600) + "\n```", inline: false } );
  return {
    author: { name: "DÖNER HAUS FALKENWALDE · Personal" },
    title: "📝 Neue Bewerbung",
    color: 0xf0b232,
    description: `### ${clip(b.name, 80)}\n**Motivation**\n\`\`\`\n${clip(b.motivation, 1000)}\n\`\`\``,
    fields: f,
    footer: { text: "HDK · Bewerbungsmenü" },
    timestamp: new Date().toISOString(),
  };
}

export function adEmbed(b: z.infer<typeof AdRequestBody>) {
  const f = [
    { name: "👤 Name", value: clip(b.name, 80), inline: true },
    { name: "📨 Kontakt", value: clip(b.contact, 80), inline: true },
  ];
  if (b.discord) f.push({ name: "💬 Discord", value: clip(b.discord, 40), inline: true });
  return {
    author: { name: "DÖNER HAUS FALKENWALDE · Werbung" },
    title: "📣 Neue Anfrage" + (b.subject ? " · " + clip(b.subject, 100) : ""),
    color: 0xa3202b,
    description: "```\n" + clip(b.message, 1000) + "\n```",
    fields: f,
    footer: { text: "HDK · Werbebanner" },
    timestamp: new Date().toISOString(),
  };
}

export async function sendHook(url: string, embed: unknown): Promise<boolean> {
  if (!DISCORD_WEBHOOK.test(url)) return false;
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "Döner Haus Falkenwalde", allowed_mentions: { parse: [] }, embeds: [embed] }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

// Same-origin, double-submit token: only a visitor who opened the form can submit it.
export function verifySubmission(request: Request, token: string) {
  const origin = new URL(request.url).origin;
  if (request.headers.get("origin") !== origin) return false;
  const cookie = request.headers.get("cookie")?.split(";").map(v => v.trim()).find(v => v.startsWith("recruit_form="))?.slice(13);
  return /^[a-f0-9]{64}$/.test(token) && cookie === token;
}
