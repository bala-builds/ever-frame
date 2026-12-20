"use client";

export default function StudioError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center">
      <h2 className="text-lg font-semibold text-[#161614]">Something went wrong</h2>
      <p className="mt-2 text-sm text-[#5c5b55]">
        {error.message || "An unexpected error occurred while loading your studio."}
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="rounded-xl bg-[#161614] px-4 py-2 text-sm font-medium text-white hover:bg-[#2d2d2a]"
        >
          Try again
        </button>
        <a
          href="/login"
          className="rounded-xl border border-[#e6e2da] px-4 py-2 text-sm font-medium hover:bg-[#f3f1ec]"
        >
          Back to sign in
        </a>
      </div>
    </div>
  );
}
