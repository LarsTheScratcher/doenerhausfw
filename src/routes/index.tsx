import { createFileRoute } from "@tanstack/react-router";
import html from "@/content/doener-haus-falkenwalde.html?raw";

// Serves the uploaded, self-contained HTML page unchanged.
export const Route = createFileRoute("/")({
  server: {
    handlers: {
      GET: () => new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }),
    },
  },
});
