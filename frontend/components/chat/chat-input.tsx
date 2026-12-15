"use client";

// Message box. Enter sends, Shift+Enter adds a new line.

import { ArrowUpIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const MAX = 2000; // same limit as the backend

export function ChatInput({ busy, onSend }: { busy: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState("");

  function submit() {
    const message = text.trim();
    if (!message || busy) return;
    onSend(message);
    setText("");
  }

  return (
    <form
      className="flex items-end gap-2 rounded-2xl border bg-card p-2 pl-3 shadow-md shadow-emerald-950/5 transition-shadow focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="Ask anything about flats, prices or areas..."
        aria-label="Message"
        maxLength={MAX}
        rows={1}
        className="max-h-40 min-h-9 resize-none border-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      <Button type="submit" size="icon-lg" className="rounded-xl" disabled={busy || !text.trim()} aria-label="Send">
        <ArrowUpIcon />
      </Button>
    </form>
  );
}
