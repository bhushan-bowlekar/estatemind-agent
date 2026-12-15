"use client";

// "/" -> the chat when logged in, else the login page.

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Spinner } from "@/components/spinner";
import { useAuth } from "@/lib/auth";

export default function Home() {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status !== "loading") router.replace(status === "in" ? "/chat" : "/login");
  }, [status, router]);

  return <Spinner />;
}
