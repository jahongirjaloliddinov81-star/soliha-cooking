import type { MetadataRoute } from "next";

/** Web app manifest: name, colours and icons used by Android, Chrome and Google. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SOLIHA COOKING — TORTlar olami!",
    short_name: "SOLIHA COOKING",
    description: "Uchqo'rg'ondagi qandolatchilik va kafe: tortlar, desertlar, pishiriqlar.",
    start_url: "/",
    display: "standalone",
    background_color: "#F4F3F0",
    theme_color: "#F4F3F0",
    lang: "uz",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-512.jpg", sizes: "512x512", type: "image/jpeg", purpose: "maskable" },
    ],
  };
}
