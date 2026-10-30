import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Editable website content (menu, address, phone, opening hours).
// GET is public (the website renders it); POST requires a valid admin session token.
const SESSION_DAYS = 14;

const Item = z.object({
  name: z.string().trim().min(1).max(60),
  desc: z.string().trim().max(200),
  price: z.string().trim().max(20),
  tag: z.string().trim().max(20).optional().default(""),
});
const Cat = z.object({
  cat: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .refine((v) => !/^\d+$/.test(v), "Kategoriename darf nicht nur aus Ziffern bestehen"),
  items: z.array(Item).max(40),
});
const Settings = z.object({
  street: z.string().trim().min(1).max(100),
  zipcity: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(3).max(40),
  hours: z.array(z.tuple([z.string().trim().min(1).max(20), z.string().trim().max(40)])).min(1).max(7),
  menu: z
    .array(Cat)
    .min(1)
    .max(12)
    .refine((a) => new Set(a.map((c) => c.cat.toLowerCase())).size === a.length, "Kategorien dürfen nicht doppelt vorkommen"),
});
const Body = z.object({ action: z.literal("save"), token: z.string().max(100), settings: Settings });

const json = (d: unknown, status = 200) =>
  Response.json(d, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/site")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { data } = await (db as any).from("site_settings").select("value").eq("key", "site").maybeSingle();
          return json({ settings: data?.value ?? null });
        } catch {
          return json({ settings: null });
        }
      },
      POST: async ({ request }) => {
        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) {
          return json({ error: parsed.error.issues[0]?.message ?? "Ungültige Eingabe" }, 400);
        }
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

        const { data: s } = await db
          .from("staff_sessions")
          .select("username, created_at")
          .eq("token", parsed.data.token)
          .maybeSingle();
        if (!s || Date.now() - new Date(s.created_at).getTime() > SESSION_DAYS * 864e5) {
          return json({ error: "Sitzung abgelaufen" }, 401);
        }
        const { data: a } = await db
          .from("staff_accounts")
          .select("username, role")
          .eq("username", s.username)
          .maybeSingle();
        if (!a || a.role !== "admin") return json({ error: "Nur für Admins" }, 403);

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await (db as any)
          .from("site_settings")
          .upsert({ key: "site", value: parsed.data.settings, updated_at: new Date().toISOString(), updated_by: a.username });
        if (error) return json({ error: "Speichern fehlgeschlagen" }, 500);
        return json({ ok: true });
      },
    },
  },
});
