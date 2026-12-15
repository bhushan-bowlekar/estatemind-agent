"use client";

// Shown while the assistant works. After a few seconds, explains why it may be slow
// (the ML API on Render's free plan sleeps and needs up to a minute to wake up).

import { useEffect, useState } from "react";

export function Thinking() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground" role="status">
      <span className="flex items-center gap-2">
        <span className="flex gap-1">
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="size-1.5 animate-bounce rounded-full bg-muted-foreground"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
        Thinking...
      </span>
      {slow && <span className="text-xs">Still working. The first search after a break can take up to a minute.</span>}
    </div>
  );
}
