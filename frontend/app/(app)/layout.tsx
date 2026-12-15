"use client";

// Pages for logged-in users: sidebar (desktop) / top bar (mobile) + the page.
// The chat list lives here (ThreadsProvider) so the sidebar and the chat page share it.
// Not logged in -> /login.

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { AppNav } from "@/components/app-nav";
import { Spinner } from "@/components/spinner";
import { useAuth } from "@/lib/auth";
import { ThreadsProvider } from "@/lib/threads";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  if (status !== "in") return <Spinner />;

  return (
    <ThreadsProvider>
      <div className="flex h-dvh flex-col bg-sidebar md:flex-row">
        <AppNav />
        {/* light content area with rounded corner against the dark sidebar */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-background md:my-2 md:mr-2 md:rounded-2xl md:shadow-xl">
          {children}
        </main>
      </div>
    </ThreadsProvider>
  );
}
