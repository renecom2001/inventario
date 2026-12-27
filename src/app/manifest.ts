import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Scaneo",
    short_name: "Scaneo",
    description: "Inventario de tu colección",
    lang: "es",
    start_url: "/",
    display: "standalone",
    background_color: "#e9edf2",
    theme_color: "#16182e",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
