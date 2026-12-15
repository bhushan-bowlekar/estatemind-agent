"use client";

// Leaflet map with a numbered pin per flat (numbers match the cards).
// Tiles: OpenStreetMap (free, no key; the attribution is required).
// Only loaded in the browser, through components/flat-map-lazy.tsx.

import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";

import { safeUrl } from "@/components/property-card";
import { bhk, crore, flatName, sqft } from "@/lib/format";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";

export type Pin = { property: Property; number: number; lat: number; lng: number };

/** Numbered round pin; built from HTML so no marker image files are needed. */
function pinIcon(n: number) {
  return L.divIcon({
    className: "",
    html: `<span class="flex size-7 items-center justify-center rounded-full border-2 border-white bg-primary text-xs font-semibold text-primary-foreground shadow-md">${n}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

/** Redraw the map when its box changes size (e.g. the side panel is dragged wider). */
function FollowSize() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

/** Zoom so every pin is visible (and again when the pins change). */
function FitToPins({ bounds }: { bounds: L.LatLngBounds }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
  }, [map, bounds]);
  return null;
}

type Props = {
  pins: Pin[];
  className?: string;
  scrollZoom?: boolean; // mouse-wheel zoom; off where the map sits inside a scrolling page
};

export default function FlatMap({ pins, className, scrollZoom = false }: Props) {
  const bounds = useMemo(() => L.latLngBounds(pins.map((p) => [p.lat, p.lng])), [pins]);

  return (
    <MapContainer
      bounds={bounds}
      scrollWheelZoom={scrollZoom}
      className={cn("isolate h-72 w-full rounded-xl border md:h-80", className)}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitToPins bounds={bounds} />
      <FollowSize />
      {pins.map(({ property: p, number, lat, lng }) => {
        const url = safeUrl(p.ap_pjt_url);
        return (
          // number in the key: Leaflet does not update a marker's title after it is made
          <Marker
            key={`${p.id}-${number}`}
            position={[lat, lng]}
            icon={pinIcon(number)}
            title={`#${number} ${flatName(p)}`}
          >
            <Popup>
              <div className="flex flex-col gap-0.5 text-sm">
                <span className="font-semibold">
                  #{number} {flatName(p)}
                </span>
                <span>
                  {crore(p.price)} · {bhk(p.bed)} · {sqft(p.area)}
                </span>
                {url && (
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    Open listing
                  </a>
                )}
              </div>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
