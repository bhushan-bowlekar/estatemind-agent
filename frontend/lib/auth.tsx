"use client";

// ===============================
// lib/auth.tsx
// ===============================
// Who is logged in, for every page:  const { user, status, login, signup, logout } = useAuth()
//   status: "loading" (checking the saved token) | "in" | "out"
// The token is kept in localStorage and checked with GET /auth/me on page load.
// ===============================

import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { api, getToken, LOGOUT_EVENT, setToken, type TokenOut, type User } from "@/lib/api";

type Status = "loading" | "in" | "out";

type AuthContextValue = {
  user: User | null;
  status: Status;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, name: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setStatus("out");
  }, []);

  // check the saved token once, when the app opens
  useEffect(() => {
    let cancelled = false;
    async function check() {
      const u = await (getToken() ? api.me().catch(() => null) : Promise.resolve(null));
      if (cancelled) return;
      if (u) {
        setUser(u);
        setStatus("in");
      } else {
        logout();
      }
    }
    check();
    return () => {
      cancelled = true;
    };
  }, [logout]);

  // any request that gets 401 logs the user out (see lib/api.ts)
  useEffect(() => {
    window.addEventListener(LOGOUT_EVENT, logout);
    return () => window.removeEventListener(LOGOUT_EVENT, logout);
  }, [logout]);

  const start = (out: TokenOut) => {
    setToken(out.access_token);
    setUser(out.user);
    setStatus("in");
  };

  const value: AuthContextValue = {
    user,
    status,
    login: async (email, password) => start(await api.login(email, password)),
    signup: async (email, name, password) => start(await api.signup(email, name, password)),
    logout,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
