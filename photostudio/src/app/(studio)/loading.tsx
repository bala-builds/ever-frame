import { Loader2 } from "lucide-react";

export default function StudioLoading() {
  return (
    <div className="flex items-center justify-center py-24 text-sm text-[#5c5b55]">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading studio…
    </div>
  );
}
