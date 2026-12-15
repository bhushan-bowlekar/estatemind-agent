// Flats picked for comparing, with Clear and Compare buttons.

import { ScaleIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { flatName, title } from "@/lib/format";
import type { Property } from "@/lib/types";

type Props = {
  flats: Property[];
  busy?: boolean;
  onRemove: (p: Property) => void;
  onClear: () => void;
  onCompare: () => void;
};

export function CompareTray({ flats, busy, onRemove, onClear, onCompare }: Props) {
  if (flats.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-accent/50 px-3 py-2 text-sm">
      <ScaleIcon className="size-4 text-primary" />
      {flats.map((p) => (
        <span key={p.id} className="flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs">
          {flatName(p)}
          <button
            type="button"
            onClick={() => onRemove(p)}
            aria-label={`Remove ${flatName(p)} from compare`}
            className="text-muted-foreground hover:text-foreground"
          >
            <XIcon className="size-3" />
          </button>
        </span>
      ))}
      <div className="ml-auto flex gap-1">
        <Button size="sm" variant="ghost" onClick={onClear}>
          Clear
        </Button>
        <Button size="sm" onClick={onCompare} disabled={busy || flats.length < 2}>
          Compare {flats.length}
        </Button>
      </div>
    </div>
  );
}

/** Add or remove a flat from a compare list (max `max`). */
export function toggleIn(list: Property[], p: Property, max: number): Property[] {
  if (list.some((x) => x.id === p.id)) return list.filter((x) => x.id !== p.id);
  return list.length < max ? [...list, p] : list;
}

/** Chat messages the assistant understands (ids let it find the exact flats). */
export function analyzeMessage(p: Property): string {
  // flatName already says the place when there is no project name
  const place = p.project_name && p.location ? ` in ${title(p.location)}` : "";
  return `Analyze ${flatName(p)}${place} (id ${p.id})`;
}

export function compareMessage(flats: Property[]): string {
  return `Compare these flats: ${flats.map((p) => `${flatName(p)} (id ${p.id})`).join(", ")}`;
}
