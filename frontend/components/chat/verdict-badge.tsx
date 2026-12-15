// Fair / Overpriced / Underpriced label, coloured.

import { Badge } from "@/components/ui/badge";
import type { Verdict } from "@/lib/types";
import { cn } from "@/lib/utils";

const STYLE: Record<Verdict, { label: string; className: string }> = {
  fair: { label: "Fair price", className: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200" },
  underpriced: {
    label: "Good deal",
    className: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  },
  overpriced: { label: "Overpriced", className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" },
  unknown: { label: "No estimate", className: "bg-muted text-muted-foreground" },
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const s = STYLE[verdict] ?? STYLE.unknown;
  return <Badge className={cn("border-transparent", s.className)}>{s.label}</Badge>;
}
