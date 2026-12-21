"use client";

export default function StudioError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-8 text-center">
      <h2 className="text-lg font-semibold text-[#1a1d1b]">Something went wrong</h2>
      <p className="mt-2 text-sm text-[#5d6058]">
        {error.message || "An unexpected error occurred while loading your studio."}
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="rounded-xl bg-[#0e4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a3326]"
        >
          Try again
        </button>
        <a
          href="/login"
          className="rounded-xl border-[1.5px] border-[#0e4332] px-4 py-2 text-sm font-medium text-[#0e4332] hover:bg-[#0e4332]/5"
        >
          Back to sign in
        </a>
      </div>
    </div>
  );
}
