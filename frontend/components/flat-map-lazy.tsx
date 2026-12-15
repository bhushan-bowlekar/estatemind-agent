"use client";

// Map of flats, loaded only in the browser (Leaflet needs `window`).
// Flats without usable coordinates are left out, with a note.

import { MapPinOffIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo } from "react";

import type { Pin } from "@/components/flat-map";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";

const FlatMap = dynamic(() => import("@/components/flat-map"), {
  ssr: false,
  loading: () => <div className="h-full min-h-72 w-full animate-pulse rounded-xl bg-muted" />,
});

// Mumbai region (Mumbai, Thane, Navi Mumbai, Palghar) with room to spare;
// a few scraped listings have 0,0 or swapped coordinates.
const inRegion = (lat: number, lng: number) => lat > 18 && lat < 21 && lng > 72 && lng < 74;

/** Pins for flats with usable coordinates; number = position in the list (matches the cards). */
export function toPins(flats: Property[]): Pin[] {
  return flats.flatMap((p, i) => {
    const lat = Number(p.latitude);
    const lng = Number(p.longitude);
    return Number.isFinite(lat) && Number.isFinite(lng) && inRegion(lat, lng)
      ? [{ property: p, number: i + 1, lat, lng }]
      : [];
  });
}

type Props = {
  flats: Property[];
  className?: string; // sizes the map (default: 18-20rem high)
  scrollZoom?: boolean; // mouse-wheel zoom (off by default: the page scroll should win)
};

export function FlatMapLazy({ flats, className, scrollZoom }: Props) {
  const pins = useMemo(() => toPins(flats), [flats]);

  if (pins.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        <MapPinOffIcon className="size-4" />
        None of these flats has a location on the map.
      </p>
    );
  }
  return (
    <div className={cn("flex flex-col gap-1", className && "min-h-0 flex-1")}>
      <FlatMap pins={pins} className={className} scrollZoom={scrollZoom} />
      {pins.length < flats.length && (
        <p className="text-xs text-muted-foreground">
          {pins.length} of {flats.length} flats shown; the others have no map location.
        </p>
      )}
    </div>
  );
}
