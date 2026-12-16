"use client";

// Market insights: loads public/insights/flats.json once, then hands one element to
// the chart engine (components/insights/engine.ts). Chart.js and Leaflet are loaded
// only in the browser. A click on a chart asks about those flats in the one ongoing
// "Market insights" chat (lib/insights-chat.ts), or starts it.

import "leaflet/dist/leaflet.css";
import "./insights.css";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Spinner } from "@/components/spinner";
import { Market, type RawData } from "@/lib/insights";
import { INSIGHTS_CHAT_TITLE, insightsChat } from "@/lib/insights-chat";
import { useThreads } from "@/lib/threads";

/** The insights chat if it still exists (it may have been deleted on another device). */
function currentChatFrom(ids: Set<string> | null): string | null {
  const id = insightsChat.get();
  if (id && ids && !ids.has(id)) {
    insightsChat.clear(id);
    return null;
  }
  return id;
}

export function InsightsView() {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const { threads } = useThreads();
  const threadIds = useRef<Set<string> | null>(null); // the engine's callbacks read the latest list
  useEffect(() => {
    threadIds.current = threads ? new Set(threads.map((t) => t.id)) : null;
  }, [threads]);

  useEffect(() => {
    const currentChat = () => currentChatFrom(threadIds.current);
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
          ask: (q) => {
            const id = currentChat();
            const ask = encodeURIComponent(q);
            router.push(id ? `/chat?thread=${id}&ask=${ask}` : `/chat?ask=${ask}&title=${encodeURIComponent(INSIGHTS_CHAT_TITLE)}&from=insights`);
          },
          chatNote: () =>
            currentChat()
              ? `It is added to your <b>${INSIGHTS_CHAT_TITLE}</b> chat.`
              : `This starts your <b>${INSIGHTS_CHAT_TITLE}</b> chat; later clicks continue in it.`,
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
