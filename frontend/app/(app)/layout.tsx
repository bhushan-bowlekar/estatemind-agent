"use client";

// Pages for logged-in users: sidebar (desktop) / top bar (mobile) + the page.
// Not logged in -> /login.

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { AppNav } from "@/components/app-nav";
import { Spinner } from "@/components/spinner";
import { useAuth } from "@/lib/auth";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  if (status !== "in") return <Spinner />;

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <AppNav />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">{children}</main>
    </div>
  );
}
