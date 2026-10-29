import { createFileRoute } from "@tanstack/react-router";
import html from "@/content/mitarbeiter.html?raw";

export const Route = createFileRoute("/mitarbeiter")({
  server: {
    handlers: {
      GET: () => new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }),
    },
  },
});
