"use client";

// Login / signup pages: night skyline background, a short pitch on the left (large
// screens) and the form card. Already logged in -> go to the chat.
// Also wakes the backend: on Render's free plan it sleeps after 15 minutes idle
// and needs up to a minute to start, so start it while the person types.

import { CalculatorIcon, FileTextIcon, SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Brand } from "@/components/brand";
import { Skyline } from "@/components/skyline";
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
    <main className="relative flex min-h-dvh flex-1 overflow-hidden bg-[#031a15] text-white">
      <Skyline className="absolute inset-0" />

      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-10 px-5 py-10 lg:grid-cols-[1.15fr_1fr] lg:px-10">
        <section className="hidden flex-col gap-8 lg:flex">
          <Brand tagline />
          <div className="flex flex-col gap-4">
            <h1 className="text-4xl leading-tight font-semibold tracking-tight xl:text-5xl">
              Your AI copilot for
              <br />
              <span className="bg-gradient-to-r from-emerald-300 to-teal-200 bg-clip-text text-transparent">
                Mumbai real estate
              </span>
            </h1>
            <p className="max-w-md text-base text-white/70">
              Search, price and compare flats in Mumbai, Thane, Navi Mumbai and Palghar, just by asking.
            </p>
          </div>
          <ul className="flex max-w-md flex-col gap-3">
            {FEATURES.map(({ icon: Icon, heading, text }) => (
              <li key={heading} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-400/15 text-emerald-300">
                  <Icon className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-medium">{heading}</span>
                  <span className="block text-sm text-white/60">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col items-center gap-6">
          <Brand tagline className="lg:hidden" />
          <div className="w-full max-w-sm">{children}</div>
          <p className="max-w-sm text-center text-xs text-white/60 lg:hidden">
            Search, price and compare flats in Mumbai, Thane, Navi Mumbai and Palghar.
          </p>
        </section>
      </div>
    </main>
  );
}

const FEATURES = [
  { icon: SearchIcon, heading: "Search in plain words", text: "\u201c2 BHK near Thane station under 1 Cr\u201d is enough." },
  { icon: CalculatorIcon, heading: "Know the fair price", text: "An ML estimate with a price range for any flat." },
  { icon: FileTextIcon, heading: "Compare and share", text: "Side-by-side comparisons and PDF reports." },
];
