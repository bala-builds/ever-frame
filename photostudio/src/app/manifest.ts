import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Everframe Studio",
    short_name: "Everframe",
    description: "Upload once, share an event QR code, and deliver fast mobile-first photo galleries.",
    start_url: "/events",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f4f1e8",
    theme_color: "#0e4332",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
