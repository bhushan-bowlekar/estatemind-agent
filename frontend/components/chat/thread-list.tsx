"use client";

// The user's past chats: search, open, rename, delete.
// Shown in the dark sidebar (tone="sidebar") and in the "Chats" dialog on phones.

import { MoreHorizontalIcon, PencilIcon, SearchIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { hideIds } from "@/lib/format";
import { useThreads } from "@/lib/threads";
import type { Thread } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  activeId: string | null;
  onNavigate?: () => void; // e.g. close the mobile dialog after picking a chat
  tone?: "sidebar" | "plain";
};

/** "Today", "Yesterday", "3 days ago", or a date. */
function when(iso: string): string {
  // the backend sends UTC without "Z"; add it so the browser does not read it as local time
  const date = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function ThreadList({ activeId, onNavigate, tone = "plain" }: Props) {
  const { threads, rename, remove } = useThreads();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [renaming, setRenaming] = useState<Thread | null>(null);
  const [deleting, setDeleting] = useState<Thread | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [working, setWorking] = useState(false);

  async function run(action: () => Promise<void>) {
    setWorking(true);
    try {
      await action();
      setRenaming(null);
      setDeleting(null);
    } finally {
      setWorking(false);
    }
  }

  async function onDelete(id: string) {
    await remove(id);
    if (id === activeId) router.replace("/chat");
  }

  const dark = tone === "sidebar";
  const q = query.trim().toLowerCase();
  const shown = threads?.filter((t) => hideIds(t.title).toLowerCase().includes(q));
  const faint = dark ? "text-sidebar-foreground/55" : "text-muted-foreground";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <label
        className={cn(
          "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm",
          dark ? "border-sidebar-border bg-sidebar-accent/60 focus-within:border-sidebar-ring" : "bg-background",
        )}
      >
        <SearchIcon className={cn("size-3.5 shrink-0", faint)} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search chats..."
          aria-label="Search chats"
          className={cn("w-full min-w-0 bg-transparent outline-none", dark && "placeholder:text-sidebar-foreground/45")}
        />
      </label>

      <p className={cn("px-2 pt-1 text-[0.7rem] font-semibold tracking-wider uppercase", faint)}>Recent</p>

      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
        {threads === null && <p className={cn("px-2 py-1 text-xs", faint)}>Loading chats...</p>}
        {threads?.length === 0 && <p className={cn("px-2 py-1 text-xs", faint)}>No chats yet. Ask something to start one.</p>}
        {threads && threads.length > 0 && shown?.length === 0 && (
          <p className={cn("px-2 py-1 text-xs", faint)}>No chats match &ldquo;{query}&rdquo;.</p>
        )}
        {shown?.map((t) => {
          const active = t.id === activeId;
          return (
            <div
              key={t.id}
              className={cn(
                "group relative flex items-center gap-1 rounded-lg pr-1 transition-colors",
                dark ? "hover:bg-sidebar-accent" : "hover:bg-muted",
                active && (dark ? "bg-sidebar-accent" : "bg-muted"),
              )}
            >
              {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-sidebar-primary" />}
              <Link
                href={`/chat?thread=${t.id}`}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className="min-w-0 flex-1 px-2.5 py-1.5"
              >
                <p className="truncate text-sm">{hideIds(t.title)}</p>
                <p className={cn("text-xs", faint)}>{when(t.updated_at)}</p>
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Options for ${hideIds(t.title)}`}
                      className={cn(dark && "text-sidebar-foreground/70 hover:bg-sidebar-border hover:text-sidebar-foreground")}
                    />
                  }
                >
                  <MoreHorizontalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => {
                      setNewTitle(t.title);
                      setRenaming(t);
                    }}
                  >
                    <PencilIcon />
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleting(t)}>
                    <Trash2Icon />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        })}
      </div>

      <Dialog open={renaming !== null} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const title = newTitle.trim();
              if (renaming && title) run(() => rename(renaming.id, title));
            }}
          >
            <DialogHeader>
              <DialogTitle>Rename chat</DialogTitle>
            </DialogHeader>
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              maxLength={100}
              aria-label="Chat name"
              autoFocus
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenaming(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={working || !newTitle.trim()}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this chat?</DialogTitle>
            <DialogDescription>
              &ldquo;{deleting?.title}&rdquo; and its messages will be deleted. Saved flats stay saved.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={working}
              onClick={() => deleting && run(() => onDelete(deleting.id))}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
