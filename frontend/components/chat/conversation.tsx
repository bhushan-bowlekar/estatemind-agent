"use client";

// One chat: messages, the compare tray and the message box.
// Mounted once per thread (the page gives it key={threadId}), so switching chats
// starts from clean state.
//   - existing chat: loads its messages from GET /threads/{id}
//   - new chat: the first answer creates the thread; the page then moves to /chat?thread=<id>
//   - failed answer (e.g. 502): the question is taken back and shown with a Retry button

import { AlertCircleIcon, RotateCwIcon, ScaleIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ChatInput } from "@/components/chat/chat-input";
import { type CardActions, MessageItem } from "@/components/chat/message-item";
import { Thinking } from "@/components/chat/thinking";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { flatName, title } from "@/lib/format";
import type { Message, Property, ReportKind } from "@/lib/types";

const MAX_COMPARE = 4;

const EXAMPLES = [
  "2 BHK in Thane under 1.5 Cr",
  "Ready to move flats in Kharghar",
  "Fair price for a 2 BHK, 650 sqft in Kharghar?",
  "1 BHK near Borivali station under 90 lakh",
];

const blank = { properties: [], filters: {}, estimate: null, analysis: null, comparison: null };

type Props = {
  threadId: string | null;
  initialMessages: Message[] | null; // given when the page already has them (just created)
  savedIds: Set<string>;
  onToggleSave: (p: Property) => void;
  onCreated: (threadId: string, messages: Message[]) => void;
  onAnswered: () => void; // refresh the chat list (order, new titles)
};

/** Index of the last message that has this kind of result, or -1. */
function lastWith(messages: Message[], kind: ReportKind): number {
  return messages.findLastIndex((m) => m[kind] !== null);
}

export function Conversation({ threadId, initialMessages, savedIds, onToggleSave, onCreated, onAnswered }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>(initialMessages ?? []);
  const [loading, setLoading] = useState(threadId !== null && initialMessages === null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ text: string; error: string } | null>(null);
  const [compare, setCompare] = useState<Property[]>([]);
  const bottom = useRef<HTMLDivElement>(null);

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
      const r = await api.chat(text, threadId);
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

  function toggleCompare(p: Property) {
    setCompare((list) =>
      list.some((x) => x.id === p.id)
        ? list.filter((x) => x.id !== p.id)
        : list.length < MAX_COMPARE
          ? [...list, p]
          : list,
    );
  }

  function runCompare() {
    const names = compare.map((p) => `${flatName(p)} (id ${p.id})`).join(", ");
    send(`Compare these flats: ${names}`);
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
    // flatName already says the place when there is no project name
    onAnalyze: (p) =>
      send(`Analyze ${flatName(p)}${p.project_name && p.location ? ` in ${title(p.location)}` : ""} (id ${p.id})`),
    onToggleSave,
    onToggleCompare: toggleCompare,
  };

  if (loading) return <Spinner label="Opening chat..." />;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
          {messages.length === 0 && !busy && (
            <div className="flex flex-col items-center gap-4 py-10 text-center">
              <h1 className="text-xl font-semibold">Hi {user?.name?.split(" ")[0]}, what are you looking for?</h1>
              <p className="max-w-md text-sm text-muted-foreground">
                Search flats in Mumbai, Thane, Navi Mumbai and Palghar, check if a price is fair, and compare
                flats side by side.
              </p>
              <div className="grid w-full max-w-lg gap-2 sm:grid-cols-2">
                {EXAMPLES.map((e) => (
                  <Button key={e} variant="outline" className="h-auto justify-start py-2 text-left whitespace-normal" onClick={() => send(e)}>
                    {e}
                  </Button>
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

      <div className="border-t bg-background">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4 py-3">
          {compare.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
              <ScaleIcon className="size-4 text-muted-foreground" />
              {compare.map((p) => (
                <span key={p.id} className="flex items-center gap-1 rounded-md bg-background px-2 py-0.5 text-xs">
                  {flatName(p)}
                  <button
                    type="button"
                    onClick={() => toggleCompare(p)}
                    aria-label={`Remove ${flatName(p)} from compare`}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <XIcon className="size-3" />
                  </button>
                </span>
              ))}
              <div className="ml-auto flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setCompare([])}>
                  Clear
                </Button>
                <Button size="sm" onClick={runCompare} disabled={busy || compare.length < 2}>
                  Compare {compare.length}
                </Button>
              </div>
            </div>
          )}
          <ChatInput busy={busy} onSend={send} />
        </div>
      </div>
    </div>
  );
}
