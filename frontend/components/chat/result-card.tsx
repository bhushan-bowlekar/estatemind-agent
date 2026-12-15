"use client";

// Shared frame for estimate / analysis / comparison results, plus a small label-value cell.

import { FileDownIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";

type Props = {
  icon: React.ElementType;
  heading: string;
  sub?: string;
  onDownload?: () => Promise<void>; // PDF report; hidden when not given
  children: React.ReactNode;
};

export function ResultCard({ icon: Icon, heading, sub, onDownload, children }: Props) {
  const [downloading, setDownloading] = useState(false);

  async function download() {
    if (!onDownload) return;
    setDownloading(true);
    try {
      await onDownload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not download the PDF.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 text-sm shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{heading}</p>
            {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
          </div>
        </div>
        {onDownload && (
          <Button size="sm" variant="outline" onClick={download} disabled={downloading}>
            {downloading ? <Loader2Icon className="animate-spin" /> : <FileDownIcon />}
            PDF
          </Button>
        )}
      </div>
      {children}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
