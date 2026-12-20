import fs from "node:fs";
import path from "node:path";

let loaded = false;

function ensureRootEnv() {
  if (loaded) return;
  loaded = true;
  if (typeof process.loadEnvFile !== "function") return;
  const candidates = [
    path.resolve(process.cwd(), "../.env"),
    path.resolve(process.cwd(), ".env"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        process.loadEnvFile(p);
      } catch {
        // Ignore if already populated
      }
    }
  }
}

export function getServerEnv() {
  ensureRootEnv();
  return {
    supabaseUrl: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    supabasePublishableKey:
      process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? "",
    r2Endpoint: process.env.R2_ENDPOINT ?? "",
    r2Bucket: process.env.R2_BUCKET ?? "everframe",
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    publicEventBaseUrl:
      process.env.PUBLIC_EVENT_BASE_URL ?? process.env.NEXT_PUBLIC_EVENT_BASE_URL ?? "http://localhost:3000",
    adminBaseUrl:
      process.env.ADMIN_BASE_URL ?? process.env.NEXT_PUBLIC_ADMIN_BASE_URL ?? "http://localhost:3001",
  };
}

export function isR2Configured(): boolean {
  const env = getServerEnv();
  return Boolean(env.r2Endpoint && env.r2Bucket && env.r2AccessKeyId && env.r2SecretAccessKey);
}
