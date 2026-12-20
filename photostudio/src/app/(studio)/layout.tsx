import { requireStudioPage } from "@/lib/auth";
import { StudioSidebar } from "@/components/StudioSidebar";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireStudioPage();

  return (
    <div className="flex min-h-screen flex-col bg-[#faf9f7] lg:flex-row">
      <StudioSidebar
        studioName={profile.studio_name || profile.display_name}
        email={profile.email}
        status={profile.status}
      />
      <main className="flex-1 overflow-x-hidden px-4 py-6 sm:px-8 lg:py-8">
        {profile.status === "pending" && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Your photographer account is awaiting administrator approval. You can browse settings,
            but creating events and uploading photos will unlock once approved.
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
