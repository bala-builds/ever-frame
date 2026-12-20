import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";

export interface AdminProfile {
  id: string;
  email: string;
  role: "admin" | "photographer";
  display_name: string;
  status: "active" | "pending" | "suspended";
}

export async function getAdminProfile(): Promise<AdminProfile | null> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const service = createServiceSupabase();
  const { data } = await service
    .from("profiles")
    .select("id, email, role, display_name, status")
    .eq("id", user.id)
    .maybeSingle();

  return (data as AdminProfile) ?? null;
}

export async function requireAdminPage(): Promise<AdminProfile> {
  const profile = await getAdminProfile();
  if (!profile) redirect("/login");
  if (profile.role !== "admin" || profile.status !== "active") {
    redirect("/login?error=forbidden");
  }
  return profile;
}

export async function requireAdminApi(): Promise<
  { admin: AdminProfile; errorResponse?: undefined } | { admin?: undefined; errorResponse: NextResponse }
> {
  const profile = await getAdminProfile();
  if (!profile) {
    return { errorResponse: NextResponse.json({ error: "Authentication required" }, { status: 401 }) };
  }
  if (profile.role !== "admin" || profile.status !== "active") {
    return { errorResponse: NextResponse.json({ error: "Administrator role required" }, { status: 403 }) };
  }
  return { admin: profile };
}

export async function writeAuditLog(params: {
  admin: AdminProfile;
  action: string;
  targetType: string;
  targetId: string;
  reason?: string;
  outcome?: "success" | "denied" | "failed";
  metadata?: Record<string, unknown>;
}) {
  const service = createServiceSupabase();
  await service.from("audit_logs").insert({
    actor_id: params.admin.id,
    actor_role: params.admin.role,
    actor_email: params.admin.email,
    action: params.action,
    target_type: params.targetType,
    target_id: params.targetId,
    reason: params.reason ?? "",
    outcome: params.outcome ?? "success",
    metadata: params.metadata ?? {},
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function csvEscape(value: unknown): string {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
