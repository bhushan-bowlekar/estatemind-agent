// 2-4 flats side by side (compare_properties tool). The winner of each row is green.

import { ScaleIcon, TrophyIcon } from "lucide-react";

import { ResultCard } from "@/components/chat/result-card";
import { VerdictBadge } from "@/components/chat/verdict-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { bhk, crore, flatName, isNum, pct, perSqft, rupees, signedPct, sqft } from "@/lib/format";
import type { Analysis, Comparison, WinFeature } from "@/lib/types";
import { cn } from "@/lib/utils";

type Row = { label: string; show: (a: Analysis) => React.ReactNode; win?: WinFeature };

const ROWS: Row[] = [
  { label: "Price", show: (a) => crore(a.price), win: "lowest_price" },
  { label: "Size", show: (a) => `${bhk(a.bed)} · ${sqft(a.area)}`, win: "biggest_area" },
  { label: "Price per sqft", show: (a) => perSqft(a.price_per_sqft), win: "lowest_price_per_sqft" },
  { label: "Our estimate", show: (a) => crore(a.estimate) },
  { label: "vs estimate", show: (a) => signedPct(a.vs_estimate_pct), win: "best_value_vs_estimate" },
  { label: "Verdict", show: (a) => <VerdictBadge verdict={a.verdict} /> },
  {
    label: "Rent per month",
    show: (a) => (isNum(a.rent_min) ? `${rupees(a.rent_min)} – ${rupees(a.rent_max)}` : "–"),
  },
  { label: "Rental yield", show: (a) => pct(a.gross_yield_pct), win: "highest_rental_yield" },
];

/** Same project twice? add the size so the columns can be told apart (like the PDF). */
function names(flats: Analysis[]): string[] {
  const base = flats.map(flatName);
  return base.map((n, i) => (base.filter((b) => b === n).length > 1 ? `${n} (${sqft(flats[i].area)})` : n));
}

export function ComparisonTable({
  comparison: c,
  onDownload,
}: {
  comparison: Comparison;
  onDownload?: () => Promise<void>;
}) {
  const headers = names(c.flats);
  const wins = (a: Analysis) => Object.values(c.winners).filter((id) => id === a.id).length;

  return (
    <ResultCard icon={ScaleIcon} heading={`Comparing ${c.flats.length} flats`} sub="Best value in each row is green" onDownload={onDownload}>
      <div className="-mx-4 overflow-x-auto px-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-32" />
              {c.flats.map((a, i) => (
                <TableHead key={a.id} className="min-w-36 align-top whitespace-normal">
                  <span className="font-semibold text-foreground">{headers[i]}</span>
                  {wins(a) > 0 && (
                    <span className="mt-0.5 flex items-center gap-1 text-xs font-normal text-green-700 dark:text-green-400">
                      <TrophyIcon className="size-3" />
                      Wins {wins(a)}
                    </span>
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {ROWS.map((row) => (
              <TableRow key={row.label}>
                <TableCell className="text-muted-foreground">{row.label}</TableCell>
                {c.flats.map((a) => {
                  const winner = row.win && c.winners[row.win] === a.id;
                  return (
                    <TableCell
                      key={a.id}
                      className={cn(winner && "bg-green-50 font-semibold text-green-800 dark:bg-green-950 dark:text-green-200")}
                    >
                      {row.show(a)}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </ResultCard>
  );
}
