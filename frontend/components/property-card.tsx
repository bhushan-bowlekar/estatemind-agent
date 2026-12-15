// One flat: price, name, place, size, tags. The page passes its own buttons as
// children (chat: Analyze / Compare / Save; saved page: Analyze / Compare / Remove).

import {
  BedDoubleIcon,
  ClockIcon,
  ExternalLinkIcon,
  HardHatIcon,
  MapPinIcon,
  RulerIcon,
  SofaIcon,
  TrainFrontIcon,
} from "lucide-react";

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

function Spec({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs text-foreground/80">
      <Icon className="size-3.5 text-primary" />
      {children}
    </span>
  );
}

export function PropertyCard({ property: p, number, highlighted, children }: Props) {
  const url = safeUrl(p.ap_pjt_url);
  const place = [title(p.location), title(p.city)].filter(Boolean).join(", ");
  return (
    <div
      className={cn(
        "flex h-full flex-col rounded-2xl border bg-card text-sm shadow-xs transition-all hover:shadow-md",
        highlighted && "border-primary/60 bg-accent/30 ring-2 ring-primary/25",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2">
            <span className="mt-0.5 shrink-0 rounded-md bg-primary px-1.5 py-0.5 text-[0.7rem] font-semibold text-primary-foreground">
              #{number}
            </span>
            <div className="min-w-0">
              <p className="text-xl leading-tight font-bold tracking-tight">{crore(p.price)}</p>
              <p className="text-xs text-muted-foreground">{perSqft(p.costpersqft)}</p>
            </div>
          </div>
          {highlighted ? (
            <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[0.7rem] font-semibold text-primary">
              In compare
            </span>
          ) : (
            p.property_type && (
              <span className="shrink-0 rounded-full border px-2 py-0.5 text-[0.7rem] font-medium text-muted-foreground">
                {title(p.property_type)}
              </span>
            )
          )}
        </div>

        <div className="min-w-0">
          <p className="truncate font-semibold" title={flatName(p)}>
            {flatName(p)}
          </p>
          {place && (
            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
              <MapPinIcon className="size-3 shrink-0" />
              {place}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Spec icon={BedDoubleIcon}>{bhk(p.bed)}</Spec>
          <Spec icon={RulerIcon}>{sqft(p.area)}</Spec>
          {p.furnish && <Spec icon={SofaIcon}>{title(p.furnish)}</Spec>}
          {p.status && <Spec icon={ClockIcon}>{title(p.status)}</Spec>}
        </div>

        {(p.station || p.builder) && (
          <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
            {p.station && (
              <p className="flex items-center gap-1 truncate">
                <TrainFrontIcon className="size-3 shrink-0" />
                {title(p.station)}
              </p>
            )}
            {p.builder && (
              <p className="flex items-center gap-1 truncate">
                <HardHatIcon className="size-3 shrink-0" />
                {title(p.builder)}
              </p>
            )}
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t pt-3">
          {children}
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary hover:underline"
            >
              Listing
              <ExternalLinkIcon className="size-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
