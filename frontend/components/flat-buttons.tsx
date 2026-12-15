// Buttons used on flat cards in the chat and on the saved page.

import { BookmarkCheckIcon, BookmarkIcon, CheckIcon, PlusIcon, SearchCheckIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export const MAX_COMPARE = 4; // compare_properties takes 2-4 flats

export function AnalyzeButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button size="sm" onClick={onClick} disabled={disabled}>
      <SearchCheckIcon />
      Analyze
    </Button>
  );
}

export function CompareButton({ selected, full, onClick }: { selected: boolean; full: boolean; onClick: () => void }) {
  return (
    <Button
      size="sm"
      variant={selected ? "secondary" : "outline"}
      onClick={onClick}
      disabled={!selected && full}
      title={!selected && full ? `You can compare up to ${MAX_COMPARE} flats` : undefined}
      aria-pressed={selected}
    >
      {selected ? <CheckIcon /> : <PlusIcon />}
      {selected ? "In compare" : "Compare"}
    </Button>
  );
}

export function SaveButton({ saved, onClick }: { saved: boolean; onClick: () => void }) {
  const label = saved ? "Remove from saved" : "Save";
  return (
    <Button size="icon-sm" variant="ghost" onClick={onClick} aria-label={label} aria-pressed={saved} title={label}>
      {saved ? <BookmarkCheckIcon className="text-primary" /> : <BookmarkIcon />}
    </Button>
  );
}
