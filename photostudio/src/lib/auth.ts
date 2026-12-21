import { cache } from "react";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

/**
 * One verified session lookup and one profile read per request.
 *
 * This used to run again in every page under the studio layout: the layout called
 * requireStudioPage(), then the page called it again, each doing a network
 * getUser() (about 85ms) plus a profile select. React's cache() makes the layout
 * and the page share the same result inside one render pass, so a soft navigation
 * pays for it once.
 */
export const getSessionProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const service = createServiceSupabase();
  const { data: profile } = await service
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return (profile as Profile) ?? null;
});

export async function requireStudioPage(): Promise<Profile> {
  const profile = await getSessionProfile();
  if (!profile) {
    redirect("/login");
  }
  if (profile.status === "suspended") {
    redirect("/login?error=suspended");
  }
  return profile;
}

export async function requireStudioApi(): Promise<
  { profile: Profile; errorResponse?: undefined } | { profile?: undefined; errorResponse: NextResponse }
> {
  const profile = await getSessionProfile();
  if (!profile) {
    return {
      errorResponse: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  if (profile.status === "suspended") {
    return {
      errorResponse: NextResponse.json({ error: "Account suspended" }, { status: 403 }),
    };
  }
  if (profile.status === "pending") {
    return {
      errorResponse: NextResponse.json({ error: "Account pending admin approval" }, { status: 403 }),
    };
  }
  return { profile };
}
