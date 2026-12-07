import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Do gola? – dnevna nogometna kviz igra",
    short_name: "Do gola?",
    description: "Svaki dan 8 nogometnih kategorija. Što rjeđi odgovor, to bliže golu.",
    lang: "hr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#14191b",
    theme_color: "#14191b",
    categories: ["games", "sports", "entertainment"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
