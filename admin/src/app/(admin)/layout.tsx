import { requireAdminPage } from "@/lib/auth";
import { AdminSidebar } from "@/components/AdminSidebar";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage();

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f7f9] lg:flex-row">
      <AdminSidebar email={admin.email} />
      <main className="flex-1 overflow-x-hidden px-4 py-6 sm:px-8 lg:py-8">{children}</main>
    </div>
  );
}
