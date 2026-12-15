"use client";

// /chat               -> new chat
// /chat?thread=<id>   -> that chat (so a reload or a shared tab reopens it)
// /chat?ask=<text>    -> new chat that asks <text> right away (used by the saved page)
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
import { useThreads } from "@/lib/threads";
import type { Message, Property } from "@/lib/types";

function ChatPage() {
  const params = useSearchParams();
  const threadId = params.get("thread");
  const ask = threadId ? null : params.get("ask");
  const router = useRouter();
  const { threads, reload } = useThreads();
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  // messages of a chat that was just created, so it is not loaded again after the URL changes
  const [fresh, setFresh] = useState<{ id: string; messages: Message[] } | null>(null);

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
      onAutoAsked={() => router.replace("/chat")}
      savedIds={savedIds}
      onToggleSave={toggleSave}
      onCreated={(id, messages) => {
        setFresh({ id, messages });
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
