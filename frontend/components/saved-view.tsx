"use client";

// Saved flats: map, cards, remove (with undo), and Analyze / Compare, which open a
// new chat that asks the assistant (/chat?ask=...). The backend gives the agent the
// saved flats, so it can analyze / compare them in any chat.

import { BookmarkIcon, MapIcon, MessageSquareIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { analyzeMessage, CompareTray, compareMessage, toggleIn } from "@/components/compare-tray";
import { AnalyzeButton, CompareButton, MAX_COMPARE } from "@/components/flat-buttons";
import { FlatMapLazy } from "@/components/flat-map-lazy";
import { PropertyCard } from "@/components/property-card";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import { flatName } from "@/lib/format";
import type { Property, Saved } from "@/lib/types";

export function SavedView() {
  const router = useRouter();
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [compare, setCompare] = useState<Property[]>([]);
  const [showMap, setShowMap] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api
      .saved()
      .then((list) => !cancelled && setSaved(list))
      .catch((err) => !cancelled && setError(err instanceof ApiError ? err.message : "Could not load saved flats."));
    return () => {
      cancelled = true;
    };
  }, []);

  const ask = (message: string) => router.push(`/chat?ask=${encodeURIComponent(message)}`);

  async function remove(item: Saved) {
    const p = item.property;
    setSaved((list) => list?.filter((s) => s.property_id !== item.property_id) ?? null);
    setCompare((list) => list.filter((x) => x.id !== p.id));
    try {
      await api.unsave(item.property_id);
      toast.success(`Removed ${flatName(p)}`, {
        duration: 8000, // time to press Undo
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              const back = await api.save(p);
              setSaved((list) => [back, ...(list ?? [])]);
            } catch {
              toast.error("Could not save it again.");
            }
          },
        },
      });
    } catch (err) {
      setSaved((list) => (list ? [item, ...list] : [item]));
      toast.error(err instanceof ApiError ? err.message : "Could not remove it.");
    }
  }

  if (error) return <p className="m-6 text-sm text-destructive">{error}</p>;
  if (saved === null) return <Spinner label="Loading saved flats..." />;

  if (saved.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
        <BookmarkIcon className="size-8 text-muted-foreground" />
        <h1 className="text-lg font-semibold">No saved flats yet</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Tap the bookmark on a flat in the chat to keep it here. You can then analyze or compare it any time.
        </p>
        <Button render={<Link href="/chat" />} nativeButton={false}>
          <MessageSquareIcon />
          Go to chat
        </Button>
      </div>
    );
  }

  const flats = saved.map((s) => s.property);
  const compareIds = new Set(compare.map((p) => p.id));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Saved flats</h1>
              <p className="text-sm text-muted-foreground">
                {saved.length} saved · pick 2-{MAX_COMPARE} to compare
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setShowMap(!showMap)} aria-expanded={showMap}>
              <MapIcon />
              {showMap ? "Hide map" : "Show map"}
            </Button>
          </div>

          {showMap && <FlatMapLazy flats={flats} />}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {saved.map((item, i) => {
              const p = item.property;
              return (
                <PropertyCard key={item.property_id} number={i + 1} property={p} highlighted={compareIds.has(p.id)}>
                  <AnalyzeButton onClick={() => ask(analyzeMessage(p))} />
                  <CompareButton
                    selected={compareIds.has(p.id)}
                    full={compare.length >= MAX_COMPARE}
                    onClick={() => setCompare((list) => toggleIn(list, p, MAX_COMPARE))}
                  />
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => remove(item)}
                    aria-label={`Remove ${flatName(p)} from saved`}
                    title="Remove from saved"
                  >
                    <Trash2Icon />
                  </Button>
                </PropertyCard>
              );
            })}
          </div>
        </div>
      </div>

      {compare.length > 0 && (
        <div className="border-t bg-background">
          <div className="mx-auto w-full max-w-5xl px-4 py-3">
            <CompareTray
              flats={compare}
              onRemove={(p) => setCompare((list) => toggleIn(list, p, MAX_COMPARE))}
              onClear={() => setCompare([])}
              onCompare={() => ask(compareMessage(compare))}
            />
          </div>
        </div>
      )}
    </div>
  );
}
