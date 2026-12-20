"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BarChart3, Camera, FolderKanban, LogOut, Plus, Settings } from "lucide-react";

const navItems = [
  { href: "/events", label: "Events", icon: FolderKanban },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Studio settings", icon: Settings },
];

export function StudioSidebar({
  studioName,
  email,
  status,
}: {
  studioName: string;
  email: string;
  status: string;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="flex w-full flex-col border-b border-[#e6e2da] bg-white lg:min-h-screen lg:w-64 lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between px-5 py-4 lg:py-6">
        <Link href="/events" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#161614] text-white">
            <Camera className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight">Everframe</p>
            <p className="truncate text-[11px] text-[#5c5b55]">{studioName || "Photo Studio"}</p>
          </div>
        </Link>
        <Link
          href="/events/new"
          className="inline-flex items-center gap-1 rounded-lg bg-[#161614] px-3 py-1.5 text-xs font-medium text-white lg:hidden"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </Link>
      </div>

      <div className="hidden px-4 pb-3 lg:block">
        <Link
          href="/events/new"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#161614] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2d2d2a]"
        >
          <Plus className="h-4 w-4" />
          New event
        </Link>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:px-3 lg:py-2">
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-[#f3f1ec] text-[#161614]"
                  : "text-[#5c5b55] hover:bg-[#faf9f7] hover:text-[#161614]"
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="hidden border-t border-[#e6e2da] p-4 lg:block">
        {status === "pending" && (
          <div className="mb-3 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
            Pending admin approval
          </div>
        )}
        <p className="truncate text-xs font-medium text-[#161614]">{email}</p>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-2.5 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-[#5c5b55] hover:bg-[#faf9f7] hover:text-[#161614]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
