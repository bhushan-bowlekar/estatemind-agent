// Price estimate for a flat the user described (estimate_price tool).

import { CalculatorIcon } from "lucide-react";

import { ResultCard, Stat } from "@/components/chat/result-card";
import { crore, perSqft, title } from "@/lib/format";
import type { Estimate } from "@/lib/types";

export function EstimateCard({ estimate: e }: { estimate: Estimate }) {
  return (
    <ResultCard
      icon={CalculatorIcon}
      heading="Price estimate"
      sub={[title(e.location), title(e.city)].filter(Boolean).join(", ")}
    >
      <div>
        <p className="text-2xl font-semibold">{crore(e.price)}</p>
        <p className="text-muted-foreground">
          Likely range {crore(e.low)} – {crore(e.high)}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="This flat" value={perSqft(e.price_per_sqft)} />
        <Stat label="Usual here" value={perSqft(e.local_price_per_sqft)} hint={e.vs_local_text} />
      </div>
      <p className="text-xs text-muted-foreground">
        Based on {e.compared_listings} listings{e.compared_same_bhk ? " of the same BHK" : ""} in this
        area. Estimates are usually within ±{Math.round(e.typical_error_pct)}%.
      </p>
    </ResultCard>
  );
}
