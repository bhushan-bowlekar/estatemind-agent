"use client";

// ===============================
// lib/threads.tsx
// ===============================
// The user's chat list, shared by the sidebar and the chat page:
//   const { threads, reload, rename, remove } = useThreads()
//   threads: null while loading
// rename / remove show a toast on failure and re-throw, so a dialog can stay open.
// ===============================

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { toast } from "sonner";

import { ApiError, api } from "@/lib/api";
import { insightsChat } from "@/lib/insights-chat";
import type { Thread } from "@/lib/types";

type ThreadsValue = {
  threads: Thread[] | null;
  reload: () => Promise<void>;
  rename: (id: string, title: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

const ThreadsContext = createContext<ThreadsValue | null>(null);

function errorText(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

export function ThreadsProvider({ children }: { children: React.ReactNode }) {
  const [threads, setThreads] = useState<Thread[] | null>(null);

  const reload = useCallback(async () => {
    try {
      setThreads(await api.threads());
    } catch (err) {
      toast.error(errorText(err, "Could not load your chats."));
      setThreads((t) => t ?? []);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .threads()
      .then((list) => !cancelled && setThreads(list))
      .catch(() => !cancelled && setThreads([]));
    return () => {
      cancelled = true;
    };
  }, []);

  const rename = useCallback(async (id: string, title: string) => {
    try {
      const t = await api.renameThread(id, title);
      setThreads((list) => list?.map((x) => (x.id === id ? t : x)) ?? null);
    } catch (err) {
      toast.error(errorText(err, "Could not rename the chat."));
      throw err;
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    try {
      await api.deleteThread(id);
      insightsChat.clear(id); // the next chart click starts a new Market insights chat
      setThreads((list) => list?.filter((x) => x.id !== id) ?? null);
      toast.success("Chat deleted");
    } catch (err) {
      toast.error(errorText(err, "Could not delete the chat."));
      throw err;
    }
  }, []);

  return <ThreadsContext.Provider value={{ threads, reload, rename, remove }}>{children}</ThreadsContext.Provider>;
}

export function useThreads(): ThreadsValue {
  const value = useContext(ThreadsContext);
  if (!value) throw new Error("useThreads must be used inside <ThreadsProvider>");
  return value;
}
