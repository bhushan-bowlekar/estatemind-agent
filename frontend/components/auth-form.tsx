"use client";

// One form for login and signup (signup adds the name field).
// Checks the basics in the browser first, then shows the backend's error if any.

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type Mode = "login" | "signup";

const TEXT = {
  login: {
    title: "Welcome back",
    description: "Log in to continue your property search.",
    button: "Log in",
    switchText: "New here?",
    switchLink: "Create an account",
    switchHref: "/signup",
  },
  signup: {
    title: "Create your account",
    description: "Your chats and saved flats are kept in your account.",
    button: "Sign up",
    switchText: "Already have an account?",
    switchLink: "Log in",
    switchHref: "/login",
  },
};

function check(mode: Mode, name: string, email: string, password: string): string | null {
  if (mode === "signup" && !name.trim()) return "Please enter your name.";
  if (!/^\S+@\S+\.\S+$/.test(email)) return "Please enter a valid email.";
  if (mode === "signup" && password.length < 8) return "Password needs at least 8 characters.";
  if (!password) return "Please enter your password.";
  return null;
}

export function AuthForm({ mode }: { mode: Mode }) {
  const { login, signup } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = TEXT[mode];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = check(mode, name, email, password);
    if (problem) return setError(problem);

    setError(null);
    setBusy(true);
    try {
      if (mode === "login") await login(email, password);
      else await signup(email, name, password);
      // the (auth) layout sends a logged-in user to the chat
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <Card className="border-white/30 bg-white/95 text-foreground shadow-2xl shadow-black/40 backdrop-blur-xl">
      <CardHeader>
        <CardTitle className="text-xl">{t.title}</CardTitle>
        <CardDescription>{t.description}</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="flex flex-col gap-4">
          {mode === "signup" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name">Name</Label>
              <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === "signup" && <p className="text-xs text-muted-foreground">At least 8 characters.</p>}
          </div>
          {error && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
        </CardContent>
        <CardFooter className="mt-4 flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Please wait..." : t.button}
          </Button>
          <p className="text-sm text-muted-foreground">
            {t.switchText}{" "}
            <Link href={t.switchHref} className="font-medium text-primary underline underline-offset-4">
              {t.switchLink}
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
