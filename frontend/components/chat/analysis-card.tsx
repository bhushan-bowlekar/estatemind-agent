// One flat analyzed (analyze_property tool): asking price vs estimate, rent, yield.

import { SearchCheckIcon } from "lucide-react";

import { ResultCard, Stat } from "@/components/chat/result-card";
import { VerdictBadge } from "@/components/chat/verdict-badge";
import { bhk, crore, flatName, isNum, pct, perSqft, rupees, signedPct, sqft, title } from "@/lib/format";
import type { Analysis } from "@/lib/types";

/** "12% above the estimate" / "5% below the estimate" */
function vsEstimate(v: number | null): string | undefined {
  if (!isNum(v)) return undefined;
  if (v === 0) return "Same as the estimate";
  return `${Math.abs(v)}% ${v > 0 ? "above" : "below"} the estimate`;
}

export function AnalysisCard({ analysis: a, onDownload }: { analysis: Analysis; onDownload?: () => Promise<void> }) {
  return (
    <ResultCard
      icon={SearchCheckIcon}
      heading={flatName(a)}
      sub={[bhk(a.bed), sqft(a.area), [title(a.location), title(a.city)].filter(Boolean).join(", ")].join(" · ")}
      onDownload={onDownload}
    >
      <div className="flex flex-wrap items-center gap-2">
        <VerdictBadge verdict={a.verdict} />
        {isNum(a.vs_estimate_pct) && (
          <span className="text-muted-foreground">{vsEstimate(a.vs_estimate_pct)}</span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Asking price" value={crore(a.price)} hint={perSqft(a.price_per_sqft)} />
        <Stat
          label="Our estimate"
          value={crore(a.estimate)}
          hint={isNum(a.estimate_low) ? `${crore(a.estimate_low)} – ${crore(a.estimate_high)}` : "Not enough data"}
        />
        <Stat label="Usual here" value={perSqft(a.local_price_per_sqft)} />
        <Stat
          label="Rent per month"
          value={isNum(a.rent_min) ? `${rupees(a.rent_min)} – ${rupees(a.rent_max)}` : "–"}
        />
        <Stat label="Gross rental yield" value={pct(a.gross_yield_pct)} hint="Yearly rent ÷ price" />
        <Stat label="vs estimate" value={signedPct(a.vs_estimate_pct)} />
      </div>
    </ResultCard>
  );
}
