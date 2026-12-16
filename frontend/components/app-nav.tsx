"use client";

// Dark green sidebar on desktop: logo, Chat / Saved / Market insights, New chat, the chat list, the user.
// On phones it becomes a top bar; the chat list opens in a dialog.

import { BarChart3Icon, BookmarkIcon, ChevronsUpDownIcon, LogOutIcon, MessageSquareIcon, MessagesSquareIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { Brand } from "@/components/brand";
import { ThreadList } from "@/components/chat/thread-list";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import { insightsChat } from "@/lib/insights-chat";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/chat", label: "Chat", icon: MessageSquareIcon },
  { href: "/saved", label: "Saved flats", icon: BookmarkIcon },
  { href: "/insights", label: "Market insights", icon: BarChart3Icon },
];

/** "Bhushan Bowlekar" -> "BB" */
function initials(name: string | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts.at(-1)![0] : (parts[0] ?? "?").slice(0, 2)).toUpperCase();
}

function Avatar({ name, className }: { name?: string; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-300 to-emerald-500 text-xs font-semibold text-emerald-950",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

/** The chat list needs ?thread= from the URL, which needs a Suspense boundary. */
function ActiveThreads(props: { onNavigate?: () => void; tone?: "sidebar" | "plain" }) {
  const params = useSearchParams();
  const pathname = usePathname();
  return <ThreadList activeId={pathname === "/chat" ? params.get("thread") : null} {...props} />;
}

function UserMenu({ compact }: { compact?: boolean }) {
  const { user, logout } = useAuth();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label="Account"
            className={cn(
              "flex items-center gap-2.5 rounded-xl text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
              compact ? "p-0.5" : "w-full border border-sidebar-border bg-sidebar-accent/50 p-2 hover:bg-sidebar-accent",
            )}
          />
        }
      >
        <Avatar name={user?.name} />
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user?.name}</span>
              <span className="block truncate text-xs text-sidebar-foreground/55">{user?.email}</span>
            </span>
            <ChevronsUpDownIcon className="size-4 shrink-0 text-sidebar-foreground/50" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={compact ? "end" : "start"} side={compact ? "bottom" : "top"} className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block truncate text-sm font-medium text-foreground">{user?.name}</span>
            <span className="block truncate text-xs font-normal">{user?.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={logout}>
          <LogOutIcon />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppNav() {
  const pathname = usePathname();
  const [chatsOpen, setChatsOpen] = useState(false);

  return (
    <aside className="flex shrink-0 items-center gap-2 bg-sidebar px-3 py-2 text-sidebar-foreground md:w-64 md:flex-col md:items-stretch md:gap-4 md:px-3 md:py-4">
      <Link href="/chat" className="rounded-lg md:px-1" aria-label="EstateMind home">
        <Brand tagline labelClassName="hidden sm:flex" />
      </Link>

      <nav className="flex flex-1 justify-end gap-1 md:flex-none md:flex-col">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              aria-label={label}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )}
            >
              <Icon className={cn("size-4", active && "text-sidebar-primary")} />
              <span className="hidden md:inline">{label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setChatsOpen(true)}
          aria-label="Your chats"
          className="flex items-center rounded-lg px-2.5 py-2 text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground md:hidden"
        >
          <MessagesSquareIcon className="size-4" />
        </button>
      </nav>

      <Button
        className="bg-sidebar-primary font-semibold text-sidebar-primary-foreground shadow-sm hover:bg-sidebar-primary/90 max-md:size-8 max-md:px-0"
        render={<Link href="/chat" aria-label="New chat" onClick={() => insightsChat.clear()} />}
        nativeButton={false}
      >
        <PlusIcon />
        <span className="hidden md:inline">New chat</span>
      </Button>

      <div className="hidden min-h-0 flex-1 flex-col md:flex">
        <Suspense>
          <ActiveThreads tone="sidebar" />
        </Suspense>
      </div>

      <div className="md:hidden">
        <UserMenu compact />
      </div>
      <div className="hidden md:block">
        <UserMenu />
      </div>

      <Dialog open={chatsOpen} onOpenChange={setChatsOpen}>
        <DialogContent className="flex max-h-[80dvh] flex-col">
          <DialogHeader>
            <DialogTitle>Your chats</DialogTitle>
          </DialogHeader>
          <Suspense>
            <ActiveThreads onNavigate={() => setChatsOpen(false)} />
          </Suspense>
        </DialogContent>
      </Dialog>
    </aside>
  );
}
