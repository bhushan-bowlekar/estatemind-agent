// One flat: name, place, price, size, tags. The page passes its own buttons as
// children (chat: Analyze / Compare / Save; saved page: Analyze / Compare / Remove).

import { ExternalLinkIcon, MapPinIcon, TrainFrontIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { bhk, crore, flatName, perSqft, sqft, title } from "@/lib/format";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  property: Property;
  number: number; // position in the list; the assistant and the map refer to flats by it
  highlighted?: boolean; // e.g. picked for comparing
  children?: React.ReactNode; // buttons
};

/** Only real web links from the scraped data (no javascript: etc.). */
export function safeUrl(url: string | null | undefined): string | null {
  return url && /^https?:\/\//.test(url) ? url : null;
}

export function PropertyCard({ property: p, number, highlighted, children }: Props) {
  const url = safeUrl(p.ap_pjt_url);
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm shadow-xs transition-colors",
        highlighted && "border-primary ring-1 ring-primary",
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
        {children}
        {url && (
          <a
            href={url}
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
