"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Activity,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  ScrollText,
  Settings,
  Users,
} from "lucide-react";

const navItems = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/photographers", label: "Photographers", icon: Users },
  { href: "/events", label: "Events", icon: FolderKanban },
  { href: "/operations", label: "Operations", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/audit", label: "Audit", icon: ScrollText },
];

export function AdminSidebar({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#0e4332]/20 bg-[#0b3326] px-4 py-3 text-white lg:hidden">
        <Link href="/" className="flex items-center gap-3">
          <img src="/logo.png" alt="Everframe" className="h-8 w-8 rounded-lg object-cover" />
          <span className="h-6 w-px bg-white/25" aria-hidden="true" />
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight">Everframe Admin</p>
            <p className="text-[11px] text-[#c8d8cf]">Operations Console</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          aria-label="Sign out"
          className="rounded-lg p-2 text-[#c8d8cf] hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </header>

      {/* Desktop Forest-Green Sidebar */}
      <aside className="hidden lg:flex lg:min-h-screen lg:w-64 lg:flex-col lg:bg-[#0b3326] lg:text-[#f4f1e8]">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <img src="/logo.png" alt="Everframe" className="h-9 w-9 rounded-lg object-cover" />
          <span className="h-7 w-px bg-white/20" aria-hidden="true" />
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight text-white">Everframe</p>
            <p className="text-[11px] text-[#c8d8cf]">Admin Console</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-white/12 text-white"
                    : "text-[#c8d8cf] hover:bg-white/5 hover:text-white"
                }`}
              >
                {active && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#b68436]"
                    aria-hidden="true"
                  />
                )}
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <p className="truncate text-xs font-medium text-white">{email}</p>
          <p className="text-[11px] text-[#c8d8cf]">Platform Administrator</p>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-[#c8d8cf] hover:bg-white/5 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile Scrollable Bottom Nav */}
      <nav
        aria-label="Admin navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-[#d7d2c4] bg-[#fbf9f3]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {navItems.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition ${
                active ? "text-[#0e4332]" : "text-[#5d6058]"
              }`}
            >
              <item.icon className="h-4.5 w-4.5" strokeWidth={active ? 2.2 : 1.75} />
              <span className="truncate">{item.label.split(" ")[0]}</span>
              {active && (
                <span
                  className="absolute bottom-0 h-[3px] w-8 rounded-t-full bg-[#0e4332]"
                  aria-hidden="true"
                />
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
