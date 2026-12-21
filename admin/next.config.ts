import type { NextConfig } from "next";
import path from "node:path";
import fs from "node:fs";

// Load shared root /Users/balaaa/everframe/.env without duplicating secrets
const rootEnvPath = path.resolve(process.cwd(), "../.env");
if (fs.existsSync(rootEnvPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(rootEnvPath);
}

const nextConfig: NextConfig = {
  // Expose ONLY non-secret public variables to the browser bundle
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    NEXT_PUBLIC_EVENT_BASE_URL:
      process.env.PUBLIC_EVENT_BASE_URL ?? process.env.NEXT_PUBLIC_EVENT_BASE_URL ?? "http://localhost:3000",
    NEXT_PUBLIC_ADMIN_BASE_URL:
      process.env.ADMIN_BASE_URL ?? process.env.NEXT_PUBLIC_ADMIN_BASE_URL ?? "http://localhost:3001",
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
