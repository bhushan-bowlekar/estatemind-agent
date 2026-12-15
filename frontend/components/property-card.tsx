// One flat: price, name, place, size, tags. The page passes its own buttons as
// children (chat: Analyze / Compare / Save; saved page: Analyze / Compare / Remove).
// Wide card (container 28rem+): picture tile on the left; narrow: tile on top.

import {
  BedDoubleIcon,
  Building2Icon,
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
    <div className="@container">
      <div
        className={cn(
          "flex h-full flex-col overflow-hidden rounded-2xl border bg-card text-sm shadow-xs transition-all hover:shadow-md @md:flex-row",
          highlighted && "border-primary/60 ring-2 ring-primary/25",
        )}
      >
        {/* picture tile: the listings have no photos, so a calm placeholder */}
        <div className="relative flex h-24 shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-50 via-emerald-100/70 to-teal-100 @md:h-auto @md:w-36">
          <div
            aria-hidden
            className="absolute inset-0 opacity-40 [background-image:radial-gradient(var(--color-emerald-300)_1px,transparent_1px)] [background-size:14px_14px]"
          />
          <span className="relative flex size-12 items-center justify-center rounded-full bg-white/90 text-primary shadow-sm">
            <Building2Icon className="size-5" />
          </span>
          <span className="absolute top-2 left-2 rounded-md bg-primary px-1.5 py-0.5 text-[0.7rem] font-semibold text-primary-foreground shadow-sm">
            #{number}
          </span>
          {highlighted && (
            <span className="absolute right-2 bottom-2 rounded-md bg-white/90 px-1.5 py-0.5 text-[0.65rem] font-semibold text-primary shadow-sm">
              In compare
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xl leading-tight font-bold tracking-tight">{crore(p.price)}</p>
              <p className="text-xs text-muted-foreground">{perSqft(p.costpersqft)}</p>
            </div>
            {p.property_type && (
              <span className="shrink-0 rounded-full border px-2 py-0.5 text-[0.7rem] font-medium text-muted-foreground">
                {title(p.property_type)}
              </span>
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
    </div>
  );
}
