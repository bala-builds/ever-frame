import { Loader2 } from "lucide-react";

export default function StudioLoading() {
  return (
    <div className="flex items-center justify-center py-24 text-sm text-[#5d6058]">
      <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0e4332]" />
      Loading studio…
    </div>
  );
}
