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
    // copy in public/face/; set it to an R2/CDN prefix to keep the ~31 MB of
    // assets off the Vercel bandwidth bill.
    NEXT_PUBLIC_FACE_MODEL_BASE: process.env.NEXT_PUBLIC_FACE_MODEL_BASE ?? "",
  },
  images: {
    unoptimized: true,
  },
  // Face models and the onnxruntime wasm bundle are served from /face/.
  // Long cache: a browser downloads them once per device (~31 MB total:
  // 2.5 MB detector, 13.6 MB embedder, 14.8 MB wasm).
  //
  // Deliberately no COOP/COEP. Cross-origin isolation is what would let the
  // threaded wasm use SharedArrayBuffer, but it also requires every cross-origin
  // subresource to opt in with CORP, and the guest gallery loads photos from R2
  // presigned URLs that send no CORP header, so isolation would break the
  // gallery. onnxruntime-web therefore runs single-threaded, which is the
  // configuration every timing number in the PR was measured in. Headers on the
  // wasm response itself do not isolate the page, so setting them here would only
  // have looked like threading was enabled.
  async headers() {
    return [
      {
        source: "/face/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  serverExternalPackages: ["sharp"],
};

export default nextConfig;
