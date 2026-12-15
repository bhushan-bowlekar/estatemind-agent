"use client";

// The user's past chats: open, rename, delete, start a new one.

import { MoreHorizontalIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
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
import type { Thread } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  threads: Thread[] | null; // null = still loading
  activeId: string | null;
  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNavigate?: () => void; // e.g. close the mobile dialog after picking a chat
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

export function ThreadList({ threads, activeId, onRename, onDelete, onNavigate }: Props) {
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

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <Button
        variant="outline"
        className="justify-start"
        render={<Link href="/chat" onClick={onNavigate} />}
        nativeButton={false}
      >
        <PlusIcon />
        New chat
      </Button>

      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
        {threads === null && <p className="px-2 py-1 text-xs text-muted-foreground">Loading chats...</p>}
        {threads?.length === 0 && (
          <p className="px-2 py-1 text-xs text-muted-foreground">No chats yet. Ask something to start one.</p>
        )}
        {threads?.map((t) => (
          <div
            key={t.id}
            className={cn(
              "group flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-muted",
              t.id === activeId && "bg-muted",
            )}
          >
            <Link
              href={`/chat?thread=${t.id}`}
              onClick={onNavigate}
              aria-current={t.id === activeId ? "page" : undefined}
              className="min-w-0 flex-1 px-2 py-1.5"
            >
              <p className="truncate text-sm">{hideIds(t.title)}</p>
              <p className="text-xs text-muted-foreground">{when(t.updated_at)}</p>
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon-xs" aria-label={`Options for ${hideIds(t.title)}`} />}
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
        ))}
      </div>

      <Dialog open={renaming !== null} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const title = newTitle.trim();
              if (renaming && title) run(() => onRename(renaming.id, title));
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
