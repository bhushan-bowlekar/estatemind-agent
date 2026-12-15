import { BookmarkIcon } from "lucide-react";

import { ComingSoon } from "@/components/coming-soon";

export default function SavedPage() {
  return (
    <ComingSoon
      icon={BookmarkIcon}
      title="Saved flats are coming soon"
      text="Flats you save from the chat will be listed here."
    />
  );
}
