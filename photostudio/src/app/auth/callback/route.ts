import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = searchParams.get("next") ?? "/events";
  const requestedNext = next.startsWith("/") && !next.startsWith("//") ? next : "/events";
  // A recovery link must land on the screen that can actually set a password.
  // Older links (and admin-initiated resets) point at /settings, so override it.
  const safeNext = type === "recovery" ? "/reset-password" : requestedNext;

  const env = getServerEnv();
  const redirectUrl = new URL(safeNext, origin);
  let response = NextResponse.redirect(redirectUrl, { status: 303 });

  const pendingCookies: { name: string; value: string; options?: Record<string, unknown> }[] = [];

  const supabase = createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookieOptions: { name: "sb-ef-studio-auth" },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          pendingCookies.push({ name, value, options });
          response.cookies.set(name, value, options as never);
        });
      },
    },
  });

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      // Often happens if email link was opened in another browser/app without the PKCE cookie
      // or already clicked once. The email itself is already confirmed by Supabase.
      // A recovery link that fails here has to say so, or the user is left signed out
      // with no password and no explanation.
      const loginUrl = new URL(safeNext === "/reset-password" ? "/reset-password" : "/login", origin);
      if (safeNext === "/reset-password") {
        loginUrl.searchParams.set("error", "expired");
      } else {
        loginUrl.searchParams.set("verified", "1");
        loginUrl.searchParams.set("next", safeNext);
      }
      return NextResponse.redirect(loginUrl, { status: 303 });
    }
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as "signup" | "email" | "recovery" | "invite" | "magiclink" | "email_change",
    });
    if (error) {
      const loginUrl = new URL(safeNext === "/reset-password" ? "/reset-password" : "/login", origin);
      if (safeNext === "/reset-password") {
        loginUrl.searchParams.set("error", "expired");
      } else {
        loginUrl.searchParams.set("verified", "1");
        loginUrl.searchParams.set("next", safeNext);
      }
      return NextResponse.redirect(loginUrl, { status: 303 });
    }
  }

  // Ensure all auth cookies are definitely set on the redirect response
  response = NextResponse.redirect(redirectUrl, { status: 303 });
  for (const c of pendingCookies) {
    response.cookies.set(c.name, c.value, c.options as never);
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}
