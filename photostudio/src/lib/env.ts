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
        // Ignore if already populated or unreadable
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
    r2AccountId: process.env.R2_ACCOUNT_ID ?? "",
    r2Endpoint: process.env.R2_ENDPOINT ?? "",
    r2Bucket: process.env.R2_BUCKET ?? "everframe",
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    cdnBaseUrl: process.env.CDN_BASE_URL ?? "",
    publicEventBaseUrl:
      process.env.PUBLIC_EVENT_BASE_URL ?? process.env.NEXT_PUBLIC_EVENT_BASE_URL ?? "http://localhost:3000",
    tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY ?? "",
    driveWebhookSecret: process.env.DRIVE_WEBHOOK_SECRET ?? "",
    googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? "",
    googlePickerApiKey: process.env.GOOGLE_PICKER_API_KEY ?? "",
    // Face embeddings run in the browser (see lib/face-embed-client.ts);
    // there is no worker URL or worker secret any more.
    faceMatchThreshold: Number(process.env.FACE_MATCH_THRESHOLD ?? "0.40"),
    faceEmbeddingModelVersion: process.env.FACE_EMBEDDING_MODEL_VERSION ?? "arcface-mbf-w600k-v1",
  };
}

export function isR2Configured(): boolean {
  const env = getServerEnv();
  return Boolean(env.r2Endpoint && env.r2Bucket && env.r2AccessKeyId && env.r2SecretAccessKey);
}

export function isDriveOAuthConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(env.googleClientId && env.googleClientSecret && env.googleRedirectUri);
}
