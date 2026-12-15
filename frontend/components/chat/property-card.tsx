"use client";

// One flat from a search. Buttons:
//   Analyze        -> asks the assistant to analyze this flat (sends a chat message)
//   Save           -> saves / unsaves it (POST / DELETE /saved)
//   Add to compare -> puts it in the compare tray (max 4)

import {
  BookmarkCheckIcon,
  BookmarkIcon,
  CheckIcon,
  ExternalLinkIcon,
  MapPinIcon,
  PlusIcon,
  SearchCheckIcon,
  TrainFrontIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { bhk, crore, flatName, perSqft, sqft, title } from "@/lib/format";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  property: Property;
  number: number; // position in the results; the assistant refers to flats by it
  saved: boolean;
  inCompare: boolean;
  compareFull: boolean;
  busy: boolean; // assistant is answering: no new questions
  onAnalyze: (p: Property) => void;
  onToggleSave: (p: Property) => void;
  onToggleCompare: (p: Property) => void;
};

export function PropertyCard({
  property: p,
  number,
  saved,
  inCompare,
  compareFull,
  busy,
  onAnalyze,
  onToggleSave,
  onToggleCompare,
}: Props) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm shadow-xs transition-colors",
        inCompare && "border-primary ring-1 ring-primary",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-semibold" title={flatName(p)}>
            <span className="shrink-0 rounded bg-muted px-1.5 text-xs font-medium text-muted-foreground">
              #{number}
            </span>
            <span className="truncate">{flatName(p)}</span>
          </p>
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <MapPinIcon className="size-3 shrink-0" />
            {[title(p.location), title(p.city)].filter(Boolean).join(", ")}
          </p>
        </div>
        <p className="shrink-0 text-base font-semibold">{crore(p.price)}</p>
      </div>

      <p className="text-muted-foreground">
        {bhk(p.bed)} · {sqft(p.area)} · {perSqft(p.costpersqft)}
      </p>

      <div className="flex flex-wrap gap-1.5">
        {p.status && <Badge variant="secondary">{title(p.status)}</Badge>}
        {p.furnish && <Badge variant="outline">{title(p.furnish)}</Badge>}
        {p.builder && <Badge variant="outline">{title(p.builder)}</Badge>}
      </div>

      {p.station && (
        <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
          <TrainFrontIcon className="size-3 shrink-0" />
          {title(p.station)}
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t pt-3">
        <Button size="sm" onClick={() => onAnalyze(p)} disabled={busy}>
          <SearchCheckIcon />
          Analyze
        </Button>
        <Button
          size="sm"
          variant={inCompare ? "secondary" : "outline"}
          onClick={() => onToggleCompare(p)}
          disabled={!inCompare && compareFull}
          title={!inCompare && compareFull ? "You can compare up to 4 flats" : undefined}
        >
          {inCompare ? <CheckIcon /> : <PlusIcon />}
          {inCompare ? "In compare" : "Compare"}
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => onToggleSave(p)}
          aria-label={saved ? "Remove from saved" : "Save"}
          aria-pressed={saved}
          title={saved ? "Remove from saved" : "Save"}
        >
          {saved ? <BookmarkCheckIcon className="text-primary" /> : <BookmarkIcon />}
        </Button>
        {p.ap_pjt_url && /^https?:\/\//.test(p.ap_pjt_url) && (
          <a
            href={p.ap_pjt_url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
          >
            Listing
            <ExternalLinkIcon className="size-3" />
          </a>
        )}
      </div>
    </div>
  );
}
