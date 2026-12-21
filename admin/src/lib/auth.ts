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

/**
 * Whether this session passed a second factor.
 *
 * The README said "enable MFA in Supabase Auth before production launch" and nothing
 * in the code checked it, so a password-only session was a full admin session. aal2
 * means a factor was verified for this session; aal1 means password only.
 */
export async function getAdminAssuranceLevel(): Promise<"aal1" | "aal2" | "unknown"> {
  const supabase = await createServerSupabase();
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return "unknown";
    return data.currentLevel === "aal2" ? "aal2" : "aal1";
  } catch {
    return "unknown";
  }
}

export async function requireAdminPage(options?: { requireAal2?: boolean }): Promise<AdminProfile> {
  const profile = await getAdminProfile();
  if (!profile) redirect("/login");
  if (profile.role !== "admin" || profile.status !== "active") {
    redirect("/login?error=forbidden");
  }
  if (options?.requireAal2 !== false) {
    const level = await getAdminAssuranceLevel();
    if (level !== "aal2") redirect("/mfa");
  }
  return profile;
}

export async function requireAdminApi(options?: { requireAal2?: boolean }): Promise<
  { admin: AdminProfile; errorResponse?: undefined } | { admin?: undefined; errorResponse: NextResponse }
> {
  const profile = await getAdminProfile();
  if (!profile) {
    return { errorResponse: NextResponse.json({ error: "Authentication required" }, { status: 401 }) };
  }
  if (profile.role !== "admin" || profile.status !== "active") {
    return { errorResponse: NextResponse.json({ error: "Administrator role required" }, { status: 403 }) };
  }

  // Destructive routes pass requireAal2: true. A denial is audited, because a
  // password-only session reaching one of them is what a phished password looks like.
  if (options?.requireAal2) {
    const level = await getAdminAssuranceLevel();
    if (level !== "aal2") {
      await writeAuditLog({
        admin: profile,
        action: "admin.step_up_required",
        targetType: "admin_session",
        targetId: profile.id,
        reason: "Blocked a destructive action at assurance level " + level,
        outcome: "denied",
      });
      return {
        errorResponse: NextResponse.json(
          { error: "A second factor is required for this action.", mfa_required: true, redirect: "/mfa" },
          { status: 403 },
        ),
      };
    }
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
