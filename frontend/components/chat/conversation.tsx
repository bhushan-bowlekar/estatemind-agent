"use client";

// One chat: header, messages, the compare tray and the message box, plus the
// map / compare panel on wide screens (side-panel.tsx).
// Mounted once per thread (the page gives it key={threadId}), so switching chats
// starts from clean state.
//   - existing chat: loads its messages from GET /threads/{id}
//   - new chat: the first answer creates the thread; the page then moves to /chat?thread=<id>
//   - failed answer (e.g. 502): the question is taken back and shown with a Retry button
//   - autoAsk (from /chat?ask=..., e.g. the saved page's Analyze button): sent once on open
//     (in an existing chat, once its messages have loaded)

import {
  AlertCircleIcon,
  CalculatorIcon,
  RotateCwIcon,
  SearchIcon,
  SparklesIcon,
  TrainFrontIcon,
  WarehouseIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";

import { ChatInput } from "@/components/chat/chat-input";
import { type CardActions, MessageItem } from "@/components/chat/message-item";
import { analyzeMessage, CompareTray, compareMessage, toggleIn } from "@/components/compare-tray";
import { MAX_COMPARE } from "@/components/flat-buttons";
import { SidePanel } from "@/components/chat/side-panel";
import { Thinking } from "@/components/chat/thinking";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Message, Property, ReportKind } from "@/lib/types";

const EXAMPLES = [
  { icon: SearchIcon, label: "Search", text: "2 BHK in Thane under 1.5 Cr" },
  { icon: WarehouseIcon, label: "Ready to move", text: "Ready to move flats in Kharghar" },
  { icon: CalculatorIcon, label: "Fair price", text: "Fair price for a 2 BHK, 650 sqft in Kharghar?" },
  { icon: TrainFrontIcon, label: "Near a station", text: "1 BHK near Borivali station under 90 lakh" },
];

const blank = { properties: [], filters: {}, estimate: null, analysis: null, comparison: null };

type Props = {
  threadId: string | null;
  title: string; // shown in the header
  initialMessages: Message[] | null; // given when the page already has them (just created)
  autoAsk?: string | null; // question to send as soon as the chat opens
  newChatTitle?: string | null; // name for the chat the first answer creates
  onAutoAsked?: () => void; // e.g. remove ?ask= from the URL so a reload does not ask again
  savedIds: Set<string>;
  onToggleSave: (p: Property) => void;
  onCreated: (threadId: string, messages: Message[]) => void;
  onAnswered: () => void; // refresh the chat list (order, new titles)
};

/** Index of the last message that has this kind of result, or -1. */
function lastWith(messages: Message[], kind: ReportKind): number {
  return messages.findLastIndex((m) => m[kind] !== null);
}

export function Conversation({
  threadId,
  title,
  initialMessages,
  autoAsk,
  newChatTitle,
  onAutoAsked,
  savedIds,
  onToggleSave,
  onCreated,
  onAnswered,
}: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>(initialMessages ?? []);
  const [loading, setLoading] = useState(threadId !== null && initialMessages === null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ text: string; error: string } | null>(null);
  const [compare, setCompare] = useState<Property[]>([]);
  const bottom = useRef<HTMLDivElement>(null);
  const autoAsked = useRef(false); // dev mode runs effects twice; ask only once

  // load an existing chat
  useEffect(() => {
    if (!threadId || initialMessages !== null) return;
    let cancelled = false;
    api
      .thread(threadId)
      .then((t) => !cancelled && setMessages(t.messages))
      .catch((err) => {
        if (cancelled) return;
        toast.error(err instanceof ApiError ? err.message : "Could not open this chat.");
        router.replace("/chat");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [threadId, initialMessages, router]);

  // question handed over in the URL (saved page -> "Analyze" / "Compare")
  const askNow = useEffectEvent((text: string) => {
    onAutoAsked?.();
    send(text);
  });
  useEffect(() => {
    if (!autoAsk || autoAsked.current || loading) return;
    autoAsked.current = true;
    askNow(autoAsk);
  }, [autoAsk, loading]);

  // keep the newest message in view
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, busy, failed]);

  async function send(text: string) {
    if (busy) return;
    const asked = [...messages, { role: "user" as const, text, ...blank }];
    setFailed(null);
    setMessages(asked);
    setBusy(true);
    try {
      const r = await api.chat(text, threadId, threadId ? null : newChatTitle);
      const answer: Message = {
        role: "assistant",
        text: r.answer,
        properties: r.properties,
        filters: r.filters,
        estimate: r.estimate,
        analysis: r.analysis,
        comparison: r.comparison,
      };
      if (threadId) setMessages([...asked, answer]);
      else onCreated(r.thread_id, [...asked, answer]);
      onAnswered();
    } catch (err) {
      setMessages(messages); // take the question back; Retry sends it again
      setFailed({ text, error: err instanceof ApiError ? err.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  const toggleCompare = (p: Property) => setCompare((list) => toggleIn(list, p, MAX_COMPARE));

  function runCompare() {
    send(compareMessage(compare));
    setCompare([]);
  }

  const download = (kind: ReportKind) => (threadId ? () => api.downloadReport(threadId, kind) : undefined);
  const lastAnalysis = lastWith(messages, "analysis");
  const lastComparison = lastWith(messages, "comparison");

  const actions: CardActions = {
    busy,
    savedIds,
    compareIds: new Set(compare.map((p) => p.id)),
    compareFull: compare.length >= MAX_COMPARE,
    onAnalyze: (p) => send(analyzeMessage(p)),
    onToggleSave,
    onToggleCompare: toggleCompare,
  };

  if (loading) return <Spinner label="Opening chat..." />;

  const latestFlats = messages.findLast((m) => m.properties.length > 0)?.properties ?? [];

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b px-4 py-3 md:px-6">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold md:text-base">{title || "Chat"}</h1>
            <p className="truncate text-xs text-muted-foreground">Mumbai · Thane · Navi Mumbai · Palghar</p>
          </div>
          <span className="flex shrink-0 items-center gap-1.5 rounded-full border bg-accent/60 px-2.5 py-1 text-xs font-medium text-accent-foreground">
            <span className="size-1.5 rounded-full bg-primary" />
            AI assistant
          </span>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
            {messages.length === 0 && !busy && (
              <div className="flex flex-col items-center gap-5 py-8 text-center md:py-14">
                <span className="flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-lg shadow-emerald-600/25">
                  <SparklesIcon className="size-6" />
                </span>
                <div className="flex flex-col gap-2">
                  <h2 className="text-2xl font-semibold tracking-tight">
                    Hi {user?.name?.split(" ")[0]}, what are you looking for?
                  </h2>
                  <p className="mx-auto max-w-md text-sm text-muted-foreground">
                    Search flats in Mumbai, Thane, Navi Mumbai and Palghar, check if a price is fair, and compare
                    flats side by side.
                  </p>
                </div>
                <div className="grid w-full max-w-xl gap-2.5 sm:grid-cols-2">
                  {EXAMPLES.map(({ icon: Icon, label, text }) => (
                    <button
                      key={text}
                      type="button"
                      onClick={() => send(text)}
                      className="group flex items-start gap-3 rounded-xl border bg-card p-3 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-muted-foreground">{label}</span>
                        <span className="block text-sm">{text}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <MessageItem
                key={i}
                message={m}
                actions={actions}
                onDownloadAnalysis={i === lastAnalysis ? download("analysis") : undefined}
                onDownloadComparison={i === lastComparison ? download("comparison") : undefined}
              />
            ))}

            {busy && <Thinking />}

            {failed && (
              <div role="alert" className="flex flex-col gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
                <p className="flex items-center gap-2 font-medium text-destructive">
                  <AlertCircleIcon className="size-4" />
                  {failed.error}
                </p>
                <p className="text-muted-foreground">&ldquo;{failed.text}&rdquo;</p>
                <Button size="sm" variant="outline" className="self-start" onClick={() => send(failed.text)}>
                  <RotateCwIcon />
                  Retry
                </Button>
              </div>
            )}
            <div ref={bottom} />
          </div>
        </div>

        <div className="bg-gradient-to-t from-background via-background to-background/0">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4 pt-1 pb-4">
            <div className="xl:hidden">
              <CompareTray
                flats={compare}
                busy={busy}
                onRemove={toggleCompare}
                onClear={() => setCompare([])}
                onCompare={runCompare}
              />
            </div>
            <ChatInput busy={busy} onSend={send} />
            <p className="text-center text-[0.7rem] text-muted-foreground">
              Prices and estimates come from listing data and a model. Check details before you decide.
            </p>
          </div>
        </div>
      </div>

      <SidePanel
        flats={latestFlats}
        compare={compare}
        busy={busy}
        onRemove={toggleCompare}
        onClear={() => setCompare([])}
        onCompare={runCompare}
      />
    </div>
  );
}
