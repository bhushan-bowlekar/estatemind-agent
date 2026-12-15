"use client";

// Shown while the assistant works. After a few seconds, explains why it may be slow
// (the ML API on Render's free plan sleeps and needs up to a minute to wake up).

import { useEffect, useState } from "react";

import { AssistantAvatar } from "@/components/chat/message-item";

export function Thinking() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex gap-3">
      <AssistantAvatar />
      <div className="flex flex-col gap-1 rounded-2xl rounded-tl-md border bg-card px-4 py-2.5 text-sm text-muted-foreground shadow-xs" role="status">
        <span className="flex items-center gap-2">
          <span className="flex gap-1">
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                className="size-1.5 animate-bounce rounded-full bg-primary"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </span>
          Thinking...
        </span>
        {slow && <span className="text-xs">Still working. The first search after a break can take up to a minute.</span>}
      </div>
    </div>
  );
}
