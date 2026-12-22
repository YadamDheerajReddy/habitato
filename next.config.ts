import type { NextConfig } from "next";
import { parseSettings, serverSchema } from "./src/lib/env/schema";

// Stops the build and the dev server when a setting is missing or malformed.
parseSettings(serverSchema, process.env);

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
