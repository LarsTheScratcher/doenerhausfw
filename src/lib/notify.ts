import { RECRUIT_KEY, mergeRecruit, sendHook, type RecruitConfigT } from "@/lib/recruit";

export type HookField = "orderWebhook" | "voucherWebhook" | "loyaltyWebhook" | "supportWebhook" | "loginWebhook";
export const SUMAC = 0xa3202b;

/** Teilweise maskierter Gutschein-Code: HDK-XXXX… */
export const maskCode = (code: string) => code.slice(0, 8) + "…";

export function staffEmbed(title: string, who: string, what: string, extra: { name: string; value: string; inline?: boolean }[] = []) {
  const now = new Date();
  return {
    author: { name: "DÖNER HAUS FALKENWALDE · System" },
    title,
    color: SUMAC,
    fields: [
      { name: "👤 Wer", value: String(who).slice(0, 80) || "–", inline: true },
      { name: "🕒 Wann", value: now.toLocaleString("de-DE", { timeZone: "Europe/Berlin" }), inline: true },
      { name: "📋 Was", value: String(what).slice(0, 900) || "–", inline: false },
      ...extra.map((f) => ({ ...f, value: String(f.value).slice(0, 900) || "–" })),
    ],
    timestamp: now.toISOString(),
  };
}

/** Sendet best effort; Fehler lassen die eigentliche Aktion nie scheitern. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function notify(db: any, field: HookField, embed: unknown) {
  try {
    const { data } = await db.from("site_settings").select("value").eq("key", RECRUIT_KEY).maybeSingle();
    const url = (mergeRecruit(data?.value) as RecruitConfigT)[field];
    if (url) await sendHook(url, embed);
  } catch {
    /* ignore */
  }
}
