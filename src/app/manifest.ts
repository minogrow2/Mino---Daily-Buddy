import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Willow — Daily Buddy",
    short_name: "Willow",
    description: "A personal life journal and productivity companion.",
    start_url: "/",
    display: "standalone",
    background_color: "#EEF2FD",
    theme_color: "#EEF2FD",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
