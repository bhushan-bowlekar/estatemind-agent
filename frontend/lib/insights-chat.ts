// ===============================
// lib/insights-chat.ts
// ===============================
// The one ongoing "Market insights" chat. Chart clicks keep adding questions to it
// instead of starting a new chat each time. It is forgotten when the user presses
// New chat, deletes it, or after a day (so it does not grow forever: every message
// sends the chat's history to the LLM again).
// ===============================

const KEY = "estatemind_insights_chat";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const INSIGHTS_CHAT_TITLE = "Market insights";

type Stored = { id: string; started: number };

export const insightsChat = {
  /** Id of the current insights chat, or null (none yet, or older than a day). */
  get(): string | null {
    try {
      const v = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Stored | null;
      return v && Date.now() - v.started < MAX_AGE_MS ? v.id : null;
    } catch {
      return null;
    }
  },
  set(id: string) {
    window.localStorage.setItem(KEY, JSON.stringify({ id, started: Date.now() } satisfies Stored));
  },
  /** Forget it (all chats, or only if it is this one). */
  clear(id?: string) {
    if (!id || insightsChat.get() === id) window.localStorage.removeItem(KEY);
  },
};
