import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { notify, staffEmbed } from "@/lib/notify";

// Staff login + account management for the self-contained Mitarbeiter page.
// Passwords are checked server-side; admin actions require a valid admin session token.
const SALT = "falkenwalde:";
const SESSION_DAYS = 14;

async function sha(t: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function token() {
  const r = crypto.getRandomValues(new Uint8Array(32));
  return [...r].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const uname = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,24}$/);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("login"), u: z.string().max(40), code: z.string().max(80) }),
  z.object({ action: z.literal("me"), token: z.string().max(100) }),
  z.object({ action: z.literal("logout"), token: z.string().max(100) }),
  z.object({ action: z.literal("list"), token: z.string().max(100) }),
  z.object({
    action: z.literal("save"),
    token: z.string().max(100),
    u: uname,
    code: z.string().min(6).max(40),
    role: z.enum(["admin", "staff"]),
    emp: z.string().max(40),
  }),
  z.object({ action: z.literal("delete"), token: z.string().max(100), u: uname }),
]);

const json = (d: unknown, status = 200) => Response.json(d, { status });

export const Route = createFileRoute("/api/public/staff")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "Ungültige Anfrage" }, 400);
        const b = parsed.data;
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

        async function session(t: string) {
          const { data: s } = await db
            .from("staff_sessions")
            .select("username, created_at")
            .eq("token", t)
            .maybeSingle();
          if (!s || Date.now() - new Date(s.created_at).getTime() > SESSION_DAYS * 864e5) return null;
          const { data: a } = await db
            .from("staff_accounts")
            .select("username, role")
            .eq("username", s.username)
            .maybeSingle();
          return a;
        }

        if (b.action === "login") {
          const u = b.u.trim().toLowerCase();
          const { data: a } = await db.from("staff_accounts").select("*").eq("username", u).maybeSingle();
          if (!a || a.hash !== (await sha(SALT + b.code))) return json({ error: "bad" }, 401);
          const t = token();
          await db.from("staff_sessions").insert({ token: t, username: u });
          await notify(db, "loginWebhook", staffEmbed("🔐 Mitarbeiter-Anmeldung", u, "Angemeldet als " + (a.role === "admin" ? "Admin" : "Mitarbeiter")));
          return json({ token: t, u, role: a.role });
        }

        const me = await session(b.token);
        if (!me) return json({ error: "Sitzung abgelaufen" }, 401);
        if (b.action === "me") return json({ u: me.username, role: me.role });
        if (b.action === "logout") {
          await db.from("staff_sessions").delete().eq("token", b.token);
          return json({ ok: true });
        }
        if (me.role !== "admin") return json({ error: "Nur für Admins" }, 403);

        if (b.action === "list") {
          const { data } = await db.from("staff_accounts").select("username, role, emp");
          return json({ accounts: data ?? [] });
        }
        if (b.action === "save") {
          const { data: taken } = await db.from("staff_accounts").select("emp").eq("username", b.u).maybeSingle();
          if (taken && taken.emp !== b.emp) return json({ error: "Dieser Benutzername ist schon vergeben." }, 409);
          await db.from("staff_accounts").delete().eq("emp", b.emp).neq("username", b.u);
          const { error } = await db
            .from("staff_accounts")
            .upsert({ username: b.u, hash: await sha(SALT + b.code), role: b.role, emp: b.emp });
          if (error) return json({ error: "Speichern fehlgeschlagen" }, 500);
          await db.from("staff_sessions").delete().eq("username", b.u);
          return json({ ok: true });
        }
        if (b.action === "delete") {
          if (b.u === me.username) return json({ error: "Eigenen Zugang nicht löschbar" }, 400);
          await db.from("staff_accounts").delete().eq("username", b.u);
          return json({ ok: true });
        }
        return json({ error: "?" }, 400);
      },
    },
  },
});
