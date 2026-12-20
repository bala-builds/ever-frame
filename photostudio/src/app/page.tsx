import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/auth";
import { ArrowRight, Camera, QrCode, ShieldCheck, Sparkles } from "lucide-react";

export default async function HomePage() {
  const profile = await getSessionProfile();
  if (profile && profile.status !== "suspended") {
    redirect("/events");
  }

  return (
    <div className="min-h-screen bg-[#faf9f7] text-[#161614]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#161614] text-white">
            <Camera className="h-4.5 w-4.5" />
          </div>
          <span className="text-lg font-semibold tracking-tight">Everframe Studio</span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="rounded-lg px-4 py-2 text-sm font-medium text-[#161614] hover:bg-[#efeae1]"
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-lg bg-[#161614] px-4 py-2 text-sm font-medium text-white hover:bg-[#2d2d2a]"
          >
            Create studio
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20 pt-14">
        <div className="max-w-2xl">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#e6e2da] bg-white px-3 py-1 text-xs font-medium text-[#5c5b55]">
            <Sparkles className="h-3.5 w-3.5" />
            v0.1 Event Delivery Platform
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl sm:leading-[1.08]">
            Upload once. Deliver every guest&apos;s favorite moments.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-[#5c5b55]">
            Create an event, print a stable QR code, upload photos directly to private edge storage
            or connect Google Drive, and let guests browse fast mobile galleries with zero app install.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 rounded-xl bg-[#161614] px-5 py-3 text-sm font-medium text-white hover:bg-[#2d2d2a]"
            >
              Start as a photographer
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-[#e6e2da] bg-white px-5 py-3 text-sm font-medium text-[#161614] hover:bg-[#f3f1ec]"
            >
              Open existing studio
            </Link>
          </div>
        </div>

        <div className="mt-20 grid gap-5 sm:grid-cols-3">
          {[
            {
              icon: QrCode,
              title: "Stable event QR codes",
              desc: "Download high-res PNG or printable PDF flyers. Update photos or details without ever reprinting the code.",
            },
            {
              icon: Camera,
              title: "Instant optimized previews",
              desc: "Direct uploads go straight to Cloudflare R2 and automatically generate stripped 320/640/1280px WebP previews.",
            },
            {
              icon: ShieldCheck,
              title: "Private by default",
              desc: "Access-code protection, short-lived signed URLs, optional watermarking, and instant revocation controls.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-[#e6e2da] bg-white p-6"
            >
              <item.icon className="h-5 w-5 text-[#161614]" />
              <h2 className="mt-4 text-base font-semibold">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5c5b55]">{item.desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
