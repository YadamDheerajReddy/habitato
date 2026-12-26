import type { MetadataRoute } from "next";
import { t } from "@/lib/i18n";

/** Lets people add Habitato to their Home Screen. On iPhone, notifications need that. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: t("app.name"), short_name: t("app.name"), description: t("app.description"),
    start_url: "/start", scope: "/", display: "standalone", background_color: "#F4F7F6", theme_color: "#00535C",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
