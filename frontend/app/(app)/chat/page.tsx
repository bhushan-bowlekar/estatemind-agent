"use client";

// /chat               -> new chat
// /chat?thread=<id>   -> that chat (so a reload or a shared tab reopens it)
// /chat?ask=<text>    -> new chat that asks <text> right away (used by the saved page)
//
// Holds what lives across chats: the chat list and which flats are saved.
// The conversation itself is in components/chat/conversation.tsx.

import { MessagesSquareIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Conversation } from "@/components/chat/conversation";
import { ThreadList } from "@/components/chat/thread-list";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, api } from "@/lib/api";
import type { Message, Property, Thread } from "@/lib/types";

function errorText(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

function ChatPage() {
  const params = useSearchParams();
  const threadId = params.get("thread");
  const ask = threadId ? null : params.get("ask");
  const router = useRouter();
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [listOpen, setListOpen] = useState(false); // chat list dialog on small screens
  // messages of a chat that was just created, so it is not loaded again after the URL changes
  const [fresh, setFresh] = useState<{ id: string; messages: Message[] } | null>(null);

  const loadThreads = useCallback(async () => {
    try {
      setThreads(await api.threads());
    } catch (err) {
      toast.error(errorText(err, "Could not load your chats."));
      setThreads((t) => t ?? []);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [list, saved] = await Promise.allSettled([api.threads(), api.saved()]);
      if (cancelled) return;
      setThreads(list.status === "fulfilled" ? list.value : []);
      if (saved.status === "fulfilled") setSavedIds(new Set(saved.value.map((s) => s.property_id)));
    }
    load();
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
      toast.error(errorText(err, "Could not update saved flats."));
    }
  }

  async function rename(id: string, title: string) {
    try {
      const t = await api.renameThread(id, title);
      setThreads((list) => list?.map((x) => (x.id === id ? t : x)) ?? null);
    } catch (err) {
      toast.error(errorText(err, "Could not rename the chat."));
      throw err;
    }
  }

  async function remove(id: string) {
    try {
      await api.deleteThread(id);
      setThreads((list) => list?.filter((x) => x.id !== id) ?? null);
      toast.success("Chat deleted");
      if (id === threadId) router.replace("/chat");
    } catch (err) {
      toast.error(errorText(err, "Could not delete the chat."));
      throw err;
    }
  }

  const list = (onNavigate?: () => void) => (
    <ThreadList threads={threads} activeId={threadId} onRename={rename} onDelete={remove} onNavigate={onNavigate} />
  );

  const initial = fresh?.id === threadId ? fresh.messages : null;

  return (
    <div className="flex min-h-0 flex-1">
      <aside className="hidden w-64 shrink-0 flex-col border-r p-3 lg:flex">{list()}</aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b px-3 py-2 lg:hidden">
          <Button variant="ghost" size="sm" onClick={() => setListOpen(true)}>
            <MessagesSquareIcon />
            Chats
          </Button>
        </div>
        <Conversation
          key={threadId ?? "new"}
          threadId={threadId}
          initialMessages={initial}
          autoAsk={ask}
          onAutoAsked={() => router.replace("/chat")}
          savedIds={savedIds}
          onToggleSave={toggleSave}
          onCreated={(id, messages) => {
            setFresh({ id, messages });
            router.replace(`/chat?thread=${id}`);
          }}
          onAnswered={loadThreads}
        />
      </div>

      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent className="flex max-h-[80dvh] flex-col">
          <DialogHeader>
            <DialogTitle>Your chats</DialogTitle>
          </DialogHeader>
          {list(() => setListOpen(false))}
        </DialogContent>
      </Dialog>
    </div>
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
