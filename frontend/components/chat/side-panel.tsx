"use client";

// Right-hand panel of the chat on wide screens (xl+): a map of the latest search
// results and the list of flats picked for comparing.
// On smaller screens the map is a toggle under each answer and the compare list
// sits above the message box (see conversation.tsx).
// The left edge is a drag handle: drag it (or focus it and use the arrow keys) to make
// the panel wider or narrower; the width is remembered in localStorage.

import { MapIcon, MapPinnedIcon, ScaleIcon, Trash2Icon, XIcon } from "lucide-react";
import { useRef, useState } from "react";

import { MAX_COMPARE } from "@/components/flat-buttons";
import { FlatMapLazy } from "@/components/flat-map-lazy";
import { Button } from "@/components/ui/button";
import { bhk, crore, flatName, title } from "@/lib/format";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";

const MIN_WIDTH = 300;
const DEFAULT_WIDTH = 360;
const WIDTH_KEY = "estatemind.panelWidth";
const STEP = 40; // arrow keys

/** Widest the panel may get: leave at least ~420px for the chat. */
function maxWidth(): number {
  return Math.max(MIN_WIDTH, Math.min(900, window.innerWidth - 256 - 420));
}

const clamp = (w: number) => Math.round(Math.min(maxWidth(), Math.max(MIN_WIDTH, w)));

function savedWidth(): number {
  const w = Number(localStorage.getItem(WIDTH_KEY));
  return Number.isFinite(w) && w > 0 ? clamp(w) : DEFAULT_WIDTH;
}

type Props = {
  flats: Property[]; // latest search results
  compare: Property[];
  busy: boolean;
  onRemove: (p: Property) => void;
  onClear: () => void;
  onCompare: () => void;
};

function PanelHeader({
  icon: Icon,
  heading,
  sub,
  right,
}: {
  icon: React.ElementType;
  heading: string;
  sub: string;
  right?: React.ReactNode;
}) {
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

/** Drag handle on the panel's left edge. */
function ResizeHandle({ width, onResize }: { width: number; onResize: (w: number) => void }) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize map panel"
      aria-valuenow={width}
      aria-valuemin={MIN_WIDTH}
      tabIndex={0}
      title="Drag to resize"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, width };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        // moving left makes the panel wider
        if (drag.current) onResize(clamp(drag.current.width + drag.current.x - e.clientX));
      }}
      onPointerUp={() => {
        drag.current = null;
        setDragging(false);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setDragging(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onResize(clamp(width + STEP));
        else if (e.key === "ArrowRight") onResize(clamp(width - STEP));
        else return;
        e.preventDefault();
      }}
      className="group absolute inset-y-0 -left-1.5 z-10 flex w-3 cursor-col-resize touch-none items-center justify-center outline-none"
    >
      <span
        className={cn(
          "h-full w-px bg-border transition-colors group-hover:bg-primary/50 group-focus-visible:bg-primary",
          dragging && "bg-primary",
        )}
      />
      <span
        className={cn(
          "absolute h-10 w-1.5 rounded-full bg-border transition-colors group-hover:bg-primary group-focus-visible:bg-primary",
          dragging && "bg-primary",
        )}
      />
    </div>
  );
}

export function SidePanel({ flats, compare, busy, onRemove, onClear, onCompare }: Props) {
  const [width, setWidth] = useState(savedWidth);

  function resize(w: number) {
    setWidth(w);
    localStorage.setItem(WIDTH_KEY, String(w));
  }

  return (
    <aside style={{ width }} className="relative hidden shrink-0 flex-col gap-3 bg-muted/30 p-3 xl:flex">
      <ResizeHandle width={width} onResize={resize} />
      <section className="flex min-h-0 flex-[3] flex-col gap-3 rounded-2xl border bg-card p-3 shadow-xs">
        <PanelHeader
          icon={MapPinnedIcon}
          heading="Flat map"
          sub={flats.length ? `${flats.length} flats from the latest search` : "Results will show up here"}
        />
        {flats.length > 0 ? (
          <FlatMapLazy flats={flats} className="h-full min-h-56 md:h-full" scrollZoom />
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
                  <span className="font-semibold text-primary">{crore(p.price)}</span> · {bhk(p.bed)} ·{" "}
                  {title(p.location)}
                </p>
              </div>
              <Button
                size="icon-xs"
                variant="ghost"
                onClick={() => onRemove(p)}
                aria-label={`Remove ${flatName(p)} from compare`}
              >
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
          <Button
            variant="outline"
            size="icon"
            onClick={onClear}
            disabled={compare.length === 0}
            aria-label="Clear compare list"
            title="Clear"
          >
            <Trash2Icon />
          </Button>
        </div>
      </section>
    </aside>
  );
}
