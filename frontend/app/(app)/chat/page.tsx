"use client";

// /chat               -> new chat
// /chat?thread=<id>   -> that chat (so a reload or a shared tab reopens it)
// /chat?ask=<text>    -> new chat that asks <text> right away (used by the saved page)
// /chat?thread=<id>&ask=<text> -> asks <text> in that chat (the Market insights chat)
// &title=<name>&from=insights  -> name the new chat and remember it as the insights chat
//
// Holds which flats are saved. The chat list is in lib/threads.tsx (shown in the
// sidebar); the conversation itself is in components/chat/conversation.tsx.

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";

import { Conversation } from "@/components/chat/conversation";
import { Spinner } from "@/components/spinner";
import { ApiError, api } from "@/lib/api";
import { hideIds } from "@/lib/format";
import { insightsChat } from "@/lib/insights-chat";
import { useThreads } from "@/lib/threads";
import type { Message, Property } from "@/lib/types";

function ChatPage() {
  const params = useSearchParams();
  const threadId = params.get("thread");
  const ask = params.get("ask");
  const newTitle = params.get("title");
  const router = useRouter();
  const { threads, reload } = useThreads();
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  // messages of a chat that was just created, so it is not loaded again after the URL changes
  const [fresh, setFresh] = useState<{ id: string; messages: Message[] } | null>(null);
  // the chat about to be created was started from Market insights (remember it there)
  const [fromInsights, setFromInsights] = useState(() => params.get("from") === "insights");

  useEffect(() => {
    let cancelled = false;
    api
      .saved()
      .then((saved) => !cancelled && setSavedIds(new Set(saved.map((s) => s.property_id))))
      .catch(() => {}); // the cards just show "Save" then
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggleSave(p: Property) {
    const wasSaved = savedIds.has(p.id);
    const update = (save: boolean) =>
      setSavedIds((ids) => {
        const next = new Set(ids);
        if (save) next.add(p.id);
        else next.delete(p.id);
        return next;
      });
    update(!wasSaved); // show it at once, undo if the server says no
    try {
      if (wasSaved) await api.unsave(p.id);
      else await api.save(p);
      toast.success(wasSaved ? "Removed from saved" : "Saved");
    } catch (err) {
      update(wasSaved);
      toast.error(err instanceof ApiError ? err.message : "Could not update saved flats.");
    }
  }

  const initial = fresh?.id === threadId ? fresh.messages : null;
  const thread = threads?.find((t) => t.id === threadId);
  const title = threadId ? hideIds(thread?.title ?? "") : "New chat";

  return (
    <Conversation
      key={threadId ?? "new"}
      threadId={threadId}
      title={title}
      initialMessages={initial}
      autoAsk={ask}
      newChatTitle={newTitle}
      onAutoAsked={() => router.replace(threadId ? `/chat?thread=${threadId}` : "/chat")}
      savedIds={savedIds}
      onToggleSave={toggleSave}
      onCreated={(id, messages) => {
        setFresh({ id, messages });
        if (fromInsights) {
          insightsChat.set(id);
          setFromInsights(false);
        }
        router.replace(`/chat?thread=${id}`);
      }}
      onAnswered={reload}
    />
  );
}

// useSearchParams needs a Suspense boundary in the App Router
export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <ChatPage />
    </Suspense>
  );
}
