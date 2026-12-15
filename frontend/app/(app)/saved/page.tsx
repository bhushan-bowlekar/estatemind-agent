import type { Metadata } from "next";

import { SavedView } from "@/components/saved-view";

export const metadata: Metadata = { title: "Saved flats | EstateMind" };

export default function SavedPage() {
  return <SavedView />;
}
