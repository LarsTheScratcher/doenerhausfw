import { createFileRoute } from "@tanstack/react-router";
import html from "@/content/mitarbeiter.html?raw";
import vouchers from "@/content/vouchers-panel.html?raw";
import loyalty from "@/content/loyalty-panel.html?raw";

export const Route = createFileRoute("/mitarbeiter")({
  head: () => ({ meta: [
    { title: "Mitarbeiterbereich – Döner Haus Falkenwalde" },
    { name: "description", content: "Geschützter Mitarbeiterbereich des Döner Haus Falkenwalde." },
    { property: "og:title", content: "Döner Haus Falkenwalde – Mitarbeiterbereich" },
    { property: "og:description", content: "Anmeldung und Verwaltung für das Team." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  server: {
    handlers: {
      GET: () => new Response(html.replace("</body>", () => vouchers + "\n" + loyalty + "\n</body>"), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }),
    },
  },
});
