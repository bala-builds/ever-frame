"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Factor = { id: string; status: string; friendly_name?: string | null };
type Enrolment = { factorId: string; qrCode: string; secret: string };

/**
 * Second factor for the admin console.
 *
 * Admin pages and destructive admin routes now require aal2, so this is the screen
 * that gets an admin from password-only to verified. It enrols a TOTP factor the
 * first time and challenges it after that. If the Supabase project does not have MFA
 * enabled, enrolment fails here with the project's own error rather than silently
 * leaving the console open.
 */
export default function AdminMfaPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [factor, setFactor] = useState<Factor | null>(null);
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: session } = await supabase.auth.getSession();
    if (!session.session) {
      router.replace("/login");
      return;
    }

    const { data, error: listErr } = await supabase.auth.mfa.listFactors();
    if (listErr) {
      setError(listErr.message);
      setLoading(false);
      return;
    }

    const totp = (data?.totp ?? []).find((f) => f.status === "verified") ?? null;
    setFactor(totp ? { id: totp.id, status: totp.status, friendly_name: totp.friendly_name } : null);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function startEnrolment() {
    setError("");
    setBusy(true);
    try {
      const supabase = createClient();
      const { data, error: enrolErr } = await supabase.auth.mfa.enroll({ factorType: "totp" });
      if (enrolErr) throw enrolErr;
      if (!data?.id || !data.totp?.qr_code) throw new Error("Enrolment did not return a QR code.");
      setEnrolment({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start two-factor setup.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const supabase = createClient();
      const factorId = enrolment?.factorId ?? factor?.id;
      if (!factorId) throw new Error("No factor to verify.");

      const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({ factorId });
      if (challengeErr) throw challengeErr;

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code: code.trim(),
      });
      if (verifyErr) throw verifyErr;

      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code did not verify.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f1e8] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-7">
        <h1 className="text-2xl font-bold tracking-tight text-[#1a1d1b]">
          {factor ? "Enter your authenticator code" : "Set up two-factor authentication"}
        </h1>
        <p className="mt-2 text-sm text-[#5d6058]">
          {factor
            ? "The admin console needs a second factor for this session."
            : "Admin actions require a second factor. Scan the code with an authenticator app, then enter the six-digit code it shows."}
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading && <p className="mt-6 text-sm text-[#5d6058]">Checking your account…</p>}

        {!loading && !factor && !enrolment && (
          <button
            type="button"
            onClick={startEnrolment}
            disabled={busy}
            className="mt-6 w-full rounded-xl bg-[#0e4332] px-4 py-3 text-sm font-medium text-white disabled:opacity-60"
          >
            {busy ? "Starting…" : "Start setup"}
          </button>
        )}

        {enrolment && (
          <div className="mt-5 space-y-3">
            <div
              className="mx-auto w-48 rounded-xl bg-white p-3"
              dangerouslySetInnerHTML={{ __html: enrolment.qrCode }}
            />
            <p className="text-center text-xs text-[#5d6058]">
              Or enter this key manually:{" "}
              <span className="font-mono text-[11px] text-[#1a1d1b]">{enrolment.secret}</span>
            </p>
          </div>
        )}

        {(factor || enrolment) && (
          <form onSubmit={verify} className="mt-5 space-y-3">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-center text-lg tracking-widest outline-none focus:border-[#0e4332]"
            />
            <button
              type="submit"
              disabled={busy || code.trim().length < 6}
              className="w-full rounded-xl bg-[#0e4332] px-4 py-3 text-sm font-medium text-white disabled:opacity-60"
            >
              {busy ? "Verifying…" : "Verify and continue"}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={signOut}
          className="mt-6 w-full text-center text-xs font-medium text-[#5d6058] hover:underline"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
