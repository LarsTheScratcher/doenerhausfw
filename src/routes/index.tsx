import { createFileRoute } from "@tanstack/react-router";
import html from "@/content/doener-haus-falkenwalde.html?raw";
import widget from "@/content/recruit-widget.html?raw";
import reviews from "@/content/customer-reviews.html?raw";
import loyalty from "@/content/customer-loyalty.html?raw";
import { RECRUIT_KEY, REVIEW_PREFIX, featuredReviews, activeCampaigns, mergeRecruit, publicRecruit } from "@/lib/recruit";

// Serves the self-contained HTML page. Editable content (menu, address, phone, hours)
// is injected server-side from the database so the page renders it immediately.
async function loadSettings(): Promise<unknown> {
  try {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (db as any).from("site_settings").select("value").eq("key", "site").maybeSingle();
    return data?.value ?? null;
  } catch {
    return null;
  }
}

// Öffentliche Bewerbungs-/Banner-Konfiguration (ohne Webhook-URLs), damit der Banner sofort erscheint.
async function loadRecruit(): Promise<unknown> {
  try {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const t = (db as any).from.bind(db);
    const [{ data: c }, { data: ads }] = await Promise.all([
      t("site_settings").select("value").eq("key", RECRUIT_KEY).maybeSingle(),
      t("site_settings").select("value").like("key", "panel:ads:%"),
    ]);
    return publicRecruit(mergeRecruit(c?.value), activeCampaigns(ads ?? []));
  } catch {
    return null;
  }
}

async function loadReviews(): Promise<unknown> {
  try {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (db as any).from("site_settings").select("value").like("key", REVIEW_PREFIX + "%").order("updated_at", { ascending: false }).limit(200);
    return featuredReviews(data ?? []);
  } catch {
    return [];
  }
}

const safeJson = (v: unknown) =>
  JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Döner Haus Falkenwalde – Speisekarte & Bewerbung" },
    { name: "description", content: "Speisekarte, Kontakt und Bewerbung beim Döner Haus Falkenwalde." },
    { property: "og:title", content: "Döner Haus Falkenwalde" },
    { property: "og:description", content: "Speisekarte, Kontakt und offene Stellen in Falkenwalde." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  server: {
    handlers: {
      GET: async () => {
        const [site, recruit, top] = await Promise.all([loadSettings(), loadRecruit(), loadReviews()]);
        const settings = safeJson(site);
        const w = widget.replace("/*__RECRUIT__*/null", () => safeJson(recruit));
        const body = html.replace("/*__SITE__*/null", () => settings).replace("</body>", () => w + reviews.replace("/*__REVIEWS__*/[]", () => safeJson(top)) + loyalty + "\n</body>");
        return new Response(body, {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
        });
      },
    },
  },
});
