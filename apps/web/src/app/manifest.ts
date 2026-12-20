import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ExamForge — Turn question papers into timed mock tests",
    short_name: "ExamForge",
    description:
      "Import question papers or generate practice tests, take timed attempts with autosave, track analytics and compete on leaderboards.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#05080c",
    theme_color: "#05080c",
    lang: "en",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
