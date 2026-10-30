import { createFileRoute } from "@tanstack/react-router";
import html from "@/content/doener-haus-falkenwalde.html?raw";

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

export const Route = createFileRoute("/")({
  server: {
    handlers: {
      GET: async () => {
        const settings = JSON.stringify(await loadSettings())
          .replace(/</g, "\\u003c")
          .replace(/\u2028/g, "\\u2028")
          .replace(/\u2029/g, "\\u2029");
        const body = html.replace("/*__SITE__*/null", () => settings);
        return new Response(body, {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
        });
      },
    },
  },
});
