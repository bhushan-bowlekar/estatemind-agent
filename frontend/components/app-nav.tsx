"use client";

// Sidebar on desktop, top bar on mobile: Chat, Saved, the user, Log out.

import { BookmarkIcon, LogOutIcon, MessageSquareIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/chat", label: "Chat", icon: MessageSquareIcon },
  { href: "/saved", label: "Saved", icon: BookmarkIcon },
];

export function AppNav() {
  const { user, logout } = useAuth();
  const pathname = usePathname();

  return (
    <aside className="flex shrink-0 items-center gap-2 border-b bg-muted/40 px-3 py-2 md:w-60 md:flex-col md:items-stretch md:gap-4 md:border-r md:border-b-0 md:p-4">
      <Brand labelClassName="hidden sm:inline" />
      <nav className="flex flex-1 gap-1 md:flex-col">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-2 md:flex-col md:items-stretch md:border-t md:pt-4">
        <div className="hidden min-w-0 md:block">
          <p className="truncate text-sm font-medium">{user?.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
        </div>
        <Button variant="outline" size="sm" onClick={logout} aria-label="Log out">
          <LogOutIcon />
          <span className="hidden sm:inline">Log out</span>
        </Button>
      </div>
    </aside>
  );
}
