import { requireStudioPage } from "@/lib/auth";
import { SettingsForm } from "@/components/SettingsForm";

export const dynamic = "force-dynamic";

/**
 * The profile is already loaded by the layout's auth check, so it is passed down
 * as props. The client form used to re-fetch /api/profile after hydration, which
 * was a second authenticated round trip for data the server had in hand.
 */
export default async function StudioSettingsPage() {
  const profile = await requireStudioPage();

  return (
    <SettingsForm
      email={profile.email}
      initialProfile={{
        display_name: profile.display_name || "",
        studio_name: profile.studio_name || "",
        contact_phone: profile.contact_phone || "",
        brand_color: profile.brand_color || "#0e4332",
      }}
    />
  );
}
