import type { MetadataRoute } from "next";
import { APP_NAME, APP_VERSION } from "@/lib/app-info";

// `version` is a widely-honoured manifest extension; it is typed via an
// intersection so it survives Next's strict MetadataRoute.Manifest type.

/**
 * Web app manifest — makes the studio installable from any modern browser
 * (Chrome/Edge "Install app", iOS "Add to Home Screen"). The studio itself
 * runs entirely on-device, so an installed copy works offline for the
 * default on-device engine.
 */
type ManifestWithVersion = MetadataRoute.Manifest & { version?: string };

export default function manifest(): ManifestWithVersion {
  return {
    name: `${APP_NAME} — AI Image Upscaler Studio`,
    short_name: APP_NAME,
    description:
      "Local-first AI image upscaler studio: faithful and creative engines, exact-4K planning, batch queue, 300 DPI export.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#07070a",
    theme_color: "#07070a",
    version: APP_VERSION,
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
