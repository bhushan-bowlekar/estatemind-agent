"use client";

// Right-hand panel of the chat on wide screens (xl+): a map of the latest search
// results and the list of flats picked for comparing.
// On smaller screens the map is a toggle under each answer and the compare list
// sits above the message box (see conversation.tsx).

import { MapIcon, MapPinnedIcon, ScaleIcon, Trash2Icon, XIcon } from "lucide-react";

import { MAX_COMPARE } from "@/components/flat-buttons";
import { FlatMapLazy } from "@/components/flat-map-lazy";
import { Button } from "@/components/ui/button";
import { bhk, crore, flatName, title } from "@/lib/format";
import type { Property } from "@/lib/types";

type Props = {
  flats: Property[]; // latest search results
  compare: Property[];
  busy: boolean;
  onRemove: (p: Property) => void;
  onClear: () => void;
  onCompare: () => void;
};

function PanelHeader({ icon: Icon, heading, sub, right }: { icon: React.ElementType; heading: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{heading}</p>
        <p className="truncate text-xs text-muted-foreground">{sub}</p>
      </div>
      {right}
    </div>
  );
}

export function SidePanel({ flats, compare, busy, onRemove, onClear, onCompare }: Props) {
  return (
    <aside className="hidden w-80 shrink-0 flex-col gap-3 border-l bg-muted/30 p-3 xl:flex 2xl:w-96">
      <section className="flex min-h-0 flex-[3] flex-col gap-3 rounded-2xl border bg-card p-3 shadow-xs">
        <PanelHeader
          icon={MapPinnedIcon}
          heading="Flat map"
          sub={flats.length ? `${flats.length} flats from the latest search` : "Results will show up here"}
        />
        {flats.length > 0 ? (
          <FlatMapLazy flats={flats} className="h-full min-h-56 md:h-full" />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
            <MapIcon className="size-6 opacity-50" />
            Search for flats and they will be pinned here.
          </div>
        )}
      </section>

      <section className="flex min-h-0 flex-[2] flex-col gap-3 rounded-2xl border bg-card p-3 shadow-xs">
        <PanelHeader
          icon={ScaleIcon}
          heading="Compare list"
          sub={`Pick 2-${MAX_COMPARE} flats with "Compare"`}
          right={
            <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
              {compare.length}/{MAX_COMPARE}
            </span>
          }
        />
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
          {compare.length === 0 && (
            <p className="m-auto max-w-52 text-center text-xs text-muted-foreground">
              Nothing picked yet. Use the Compare button on a flat card.
            </p>
          )}
          {compare.map((p) => (
            <div key={p.id} className="flex items-center gap-2 rounded-xl border bg-background px-2.5 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{flatName(p)}</p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="font-semibold text-primary">{crore(p.price)}</span> · {bhk(p.bed)} · {title(p.location)}
                </p>
              </div>
              <Button size="icon-xs" variant="ghost" onClick={() => onRemove(p)} aria-label={`Remove ${flatName(p)} from compare`}>
                <XIcon />
              </Button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onCompare} disabled={busy || compare.length < 2}>
            <ScaleIcon />
            Compare {compare.length > 1 ? compare.length : ""} flats
          </Button>
          <Button variant="outline" size="icon" onClick={onClear} disabled={compare.length === 0} aria-label="Clear compare list" title="Clear">
            <Trash2Icon />
          </Button>
        </div>
      </section>
    </aside>
  );
}
