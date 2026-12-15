"use client";

import { MessageSquareIcon } from "lucide-react";

import { ComingSoon } from "@/components/coming-soon";
import { useAuth } from "@/lib/auth";

export default function ChatPage() {
  const { user } = useAuth();
  return (
    <ComingSoon
      icon={MessageSquareIcon}
      title={`Hi ${user?.name ?? ""}, the chat is coming next`}
      text="Here you will search flats, get price estimates and compare them with the assistant."
    />
  );
}
