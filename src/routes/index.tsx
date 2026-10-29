import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Döner Haus Falkenwalde – Echter Geschmack. Frisch vom Spieß." },
      { name: "description", content: "Döner Haus Falkenwalde – frischer Döner vom Spieß." },
      { property: "og:title", content: "Döner Haus Falkenwalde" },
      { property: "og:description", content: "Echter Geschmack. Frisch vom Spieß." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  useEffect(() => {
    window.location.replace("/doener-haus-falkenwalde.html");
  }, []);
  return null;
}
