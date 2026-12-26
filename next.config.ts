import type { NextConfig } from "next";
import { keysMatch } from "./src/lib/env/keys";
import { parseSettings, serverSchema } from "./src/lib/env/schema";

// Stops the build and the dev server when a setting is missing or malformed.
const settings = parseSettings(serverSchema, process.env);
if (!keysMatch(settings.NEXT_PUBLIC_VAPID_PUBLIC_KEY, settings.VAPID_PRIVATE_KEY)) {
  throw new Error("NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY do not belong together. Copy both from the same .env.local.");
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Pages carry a fresh security nonce, so each one is rendered per request.
  // That rules out cacheComponents, which the starter template turns on.
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  async headers() {
    return [
      {
        // The Content-Security-Policy needs a nonce, so src/proxy.ts sets it.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
