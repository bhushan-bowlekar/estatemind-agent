"use client";

// One message. User: a bubble on the right. Assistant: the answer, then whatever the
// tools found for it (flat cards, estimate, analysis, comparison).

import { useState } from "react";

import { AnalysisCard } from "@/components/chat/analysis-card";
import { ComparisonTable } from "@/components/chat/comparison-table";
import { EstimateCard } from "@/components/chat/estimate-card";
import { Markdown } from "@/components/chat/markdown";
import { PropertyCard } from "@/components/chat/property-card";
import { Button } from "@/components/ui/button";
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

  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
          {m.text}
        </p>
      </div>
    );
  }

  const cards = showAll ? m.properties : m.properties.slice(0, FIRST_CARDS);

  return (
    <div className="flex flex-col gap-3">
      <Markdown text={m.text} />

      {m.estimate && <EstimateCard estimate={m.estimate} />}
      {m.analysis && <AnalysisCard analysis={m.analysis} onDownload={onDownloadAnalysis} />}
      {m.comparison && <ComparisonTable comparison={m.comparison} onDownload={onDownloadComparison} />}

      {m.properties.length > 0 && (
        <div className="@container flex flex-col gap-2">
          {/* two columns only when the chat column itself is wide enough */}
          <div className="grid gap-3 @xl:grid-cols-2">
            {cards.map((p, i) => (
              <PropertyCard
                key={p.id}
                number={i + 1}
                property={p}
                saved={actions.savedIds.has(p.id)}
                inCompare={actions.compareIds.has(p.id)}
                compareFull={actions.compareFull}
                busy={actions.busy}
                onAnalyze={actions.onAnalyze}
                onToggleSave={actions.onToggleSave}
                onToggleCompare={actions.onToggleCompare}
              />
            ))}
          </div>
          {m.properties.length > FIRST_CARDS && (
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowAll(!showAll)}>
              {showAll ? "Show fewer" : `Show all ${m.properties.length} flats`}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
