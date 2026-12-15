"use client";

// One message. User: a bubble on the right. Assistant: the answer, then whatever the
// tools found for it (flat cards, estimate, analysis, comparison).

import { MapIcon } from "lucide-react";
import { useState } from "react";

import { AnalysisCard } from "@/components/chat/analysis-card";
import { ComparisonTable } from "@/components/chat/comparison-table";
import { EstimateCard } from "@/components/chat/estimate-card";
import { Markdown } from "@/components/chat/markdown";
import { AnalyzeButton, CompareButton, SaveButton } from "@/components/flat-buttons";
import { FlatMapLazy } from "@/components/flat-map-lazy";
import { PropertyCard } from "@/components/property-card";
import { Button } from "@/components/ui/button";
import { hideIds } from "@/lib/format";
import type { Message, Property } from "@/lib/types";

const FIRST_CARDS = 4; // show the rest on "Show all"

export type CardActions = {
  busy: boolean;
  savedIds: Set<string>;
  compareIds: Set<string>;
  compareFull: boolean;
  onAnalyze: (p: Property) => void;
  onToggleSave: (p: Property) => void;
  onToggleCompare: (p: Property) => void;
};

type Props = {
  message: Message;
  actions: CardActions;
  // PDF only for the latest analysis / comparison: the backend builds it from the latest one
  onDownloadAnalysis?: () => Promise<void>;
  onDownloadComparison?: () => Promise<void>;
};

export function MessageItem({ message: m, actions, onDownloadAnalysis, onDownloadComparison }: Props) {
  const [showAll, setShowAll] = useState(false);
  const [showMap, setShowMap] = useState(false);

  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
          {hideIds(m.text)}
        </p>
      </div>
    );
  }

  const cards = showAll ? m.properties : m.properties.slice(0, FIRST_CARDS);

  return (
    <div className="flex flex-col gap-3">
      <Markdown text={hideIds(m.text)} />

      {m.estimate && <EstimateCard estimate={m.estimate} />}
      {m.analysis && <AnalysisCard analysis={m.analysis} onDownload={onDownloadAnalysis} />}
      {m.comparison && <ComparisonTable comparison={m.comparison} onDownload={onDownloadComparison} />}

      {m.properties.length > 0 && (
        <div className="@container flex flex-col gap-2">
          {/* two columns only when the chat column itself is wide enough */}
          {showMap && <FlatMapLazy flats={m.properties} />}
          <div className="grid gap-3 @xl:grid-cols-2">
            {cards.map((p, i) => (
              <PropertyCard key={p.id} number={i + 1} property={p} highlighted={actions.compareIds.has(p.id)}>
                <AnalyzeButton onClick={() => actions.onAnalyze(p)} disabled={actions.busy} />
                <CompareButton
                  selected={actions.compareIds.has(p.id)}
                  full={actions.compareFull}
                  onClick={() => actions.onToggleCompare(p)}
                />
                <SaveButton saved={actions.savedIds.has(p.id)} onClick={() => actions.onToggleSave(p)} />
              </PropertyCard>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {m.properties.length > FIRST_CARDS && (
              <Button variant="ghost" size="sm" onClick={() => setShowAll(!showAll)}>
                {showAll ? "Show fewer" : `Show all ${m.properties.length} flats`}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setShowMap(!showMap)} aria-expanded={showMap}>
              <MapIcon />
              {showMap ? "Hide map" : "Map"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
