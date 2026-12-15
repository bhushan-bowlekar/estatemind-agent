"use client";

// Login / signup pages: centered card. Already logged in -> go to the chat.
// Also wakes the backend: on Render's free plan it sleeps after 15 minutes idle
// and needs up to a minute to start, so start it while the person types.

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Brand } from "@/components/brand";
import { Spinner } from "@/components/spinner";
import { API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "in") router.replace("/chat");
  }, [status, router]);

  useEffect(() => {
    fetch(`${API_URL}/health`).catch(() => {}); // only to wake it; the answer is not needed
  }, []);

  if (status !== "out") return <Spinner />;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      <Brand />
      <div className="w-full max-w-sm">{children}</div>
      <p className="max-w-sm text-center text-xs text-muted-foreground">
        Search, price and compare flats in Mumbai, Thane, Navi Mumbai and Palghar.
      </p>
    </main>
  );
}
