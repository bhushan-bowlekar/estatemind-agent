"use client";

// One message. User: a bubble on the right. Assistant: the answer, then whatever the
// tools found for it (flat cards, estimate, analysis, comparison).

import { MapIcon, SparklesIcon } from "lucide-react";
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
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-br from-emerald-600 to-emerald-700 px-4 py-2.5 text-sm whitespace-pre-wrap text-white shadow-sm">
          {hideIds(m.text)}
        </p>
      </div>
    );
  }

  const cards = showAll ? m.properties : m.properties.slice(0, FIRST_CARDS);

  return (
    <div className="flex gap-3">
      <AssistantAvatar />
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1">
        <Markdown text={hideIds(m.text)} />

        {m.estimate && <EstimateCard estimate={m.estimate} />}
        {m.analysis && <AnalysisCard analysis={m.analysis} onDownload={onDownloadAnalysis} />}
        {m.comparison && <ComparisonTable comparison={m.comparison} onDownload={onDownloadComparison} />}

        {m.properties.length > 0 && (
          <div className="@container flex flex-col gap-2">
            {showMap && <FlatMapLazy flats={m.properties} />}
            {/* two cards per row once the chat column is wide enough (32rem+) */}
            <div className="grid gap-3 @lg:grid-cols-2">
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
    </div>
  );
}

export function AssistantAvatar() {
  return (
    <span className="hidden size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-sm sm:flex">
      <SparklesIcon className="size-4" />
    </span>
  );
}
