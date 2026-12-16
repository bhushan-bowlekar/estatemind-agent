"use client";

// Market insights: loads public/insights/flats.json once, then hands one element to
// the chart engine (components/insights/engine.ts). Chart.js and Leaflet are loaded
// only in the browser. A click on a chart opens a new chat that asks about those flats.

import "leaflet/dist/leaflet.css";
import "./insights.css";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Spinner } from "@/components/spinner";
import { Market, type RawData } from "@/lib/insights";

export function InsightsView() {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const [res, { mountInsights }, L] = await Promise.all([
          fetch("/insights/flats.json"),
          import("./engine"),
          import("leaflet"),
        ]);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as RawData;
        if (cancelled || !root.current) return;
        setStatus("ready");
        cleanup = mountInsights(root.current, {
          market: new Market(data),
          L: L.default ?? L,
          ask: (q) => router.push(`/chat?ask=${encodeURIComponent(q)}`),
          note: (text) => toast(text),
        });
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [router]);

  return (
    <>
      {status === "loading" && <Spinner />}
      {status === "error" && (
        <p className="p-8 text-sm text-muted-foreground">Could not load the market data. Please reload the page.</p>
      )}
      <div ref={root} className="ins" />
    </>
  );
}
