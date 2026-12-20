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
    // Where the face models and the ORT runtime are served from. Empty means the
    // copy in public/face/; set it to an R2/CDN prefix to keep the ~16 MB of
    // weights off the Vercel bandwidth bill.
    NEXT_PUBLIC_FACE_MODEL_BASE: process.env.NEXT_PUBLIC_FACE_MODEL_BASE ?? "",
  },
  images: {
    unoptimized: true,
  },
  // Face models and the onnxruntime wasm bundle are served from /face/.
  // Long cache: a browser downloads them once per device (~16 MB).
  // COOP/COEP are what allow multi-threaded wasm; without them ORT falls back
  // to a single thread, which still works but is slower.
  async headers() {
    return [
      {
        source: "/face/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  serverExternalPackages: ["sharp"],
};

export default nextConfig;
