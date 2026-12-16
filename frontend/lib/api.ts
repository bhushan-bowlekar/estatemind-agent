// ===============================
// lib/api.ts
// ===============================
// One typed client for every call to the backend (FastAPI, src/api/*).
//   - adds "Authorization: Bearer <token>" when logged in
//   - turns backend errors into ApiError with a message a person can read
//   - on 401 (token expired / invalid) clears the token and tells the app to log out
// ===============================

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const TOKEN_KEY = "estatemind_token";
export const LOGOUT_EVENT = "estatemind:logout";

import type { ChatResponse, ReportKind, Saved, Thread, ThreadDetail } from "@/lib/types";

// ---------- types (match the backend's response models) ----------
export type User = { id: number; email: string; name: string };
export type TokenOut = { access_token: string; token_type: string; user: User };

// ---------- token storage ----------
export function getToken(): string | null {
  return typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

// ---------- errors ----------
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Backend "detail" can be a string, {message}, or a list of validation errors. */
function errorMessage(status: number, detail: unknown): string {
  // 502 = the LLM provider failed (rate limit, outage); its raw error is not useful to people
  if (status === 502) return "The assistant is busy right now. Please try again in a few seconds.";
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "message" in detail) return String(detail.message);
  if (Array.isArray(detail) && detail[0]?.msg) {
    const field = detail[0].loc?.at(-1);
    return field ? `${field}: ${detail[0].msg}` : detail[0].msg;
  }
  return `Something went wrong (error ${status}).`;
}

// ---------- request ----------
type Options = { method?: string; body?: unknown };

/** fetch with the login token; throws ApiError when the response is not ok. */
async function send(path: string, { method = "GET", body }: Options = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Is the backend running?");
  }

  if (res.status === 401 && token) {
    setToken(null);
    window.dispatchEvent(new Event(LOGOUT_EVENT));
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, errorMessage(res.status, data.detail));
  }
  return res;
}

export async function request<T>(path: string, options: Options = {}): Promise<T> {
  const res = await send(path, options);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** Download a file that needs the login token (a plain <a href> cannot send it). */
async function download(path: string, filename: string) {
  const blob = await (await send(path)).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // give the browser time to start the download
}

// ---------- endpoints ----------
export const api = {
  signup: (email: string, name: string, password: string) =>
    request<TokenOut>("/auth/signup", { method: "POST", body: { email, name, password } }),
  login: (email: string, password: string) =>
    request<TokenOut>("/auth/login", { method: "POST", body: { email, password } }),
  me: () => request<User>("/auth/me"),

  // title: name for a new chat (e.g. "Market insights"); ignored for an existing one
  chat: (message: string, thread_id?: string | null, title?: string | null) =>
    request<ChatResponse>("/chat", { method: "POST", body: { message, thread_id: thread_id ?? null, title: title ?? null } }),

  threads: () => request<Thread[]>("/threads"),
  thread: (id: string) => request<ThreadDetail>(`/threads/${id}`),
  renameThread: (id: string, title: string) =>
    request<Thread>(`/threads/${id}`, { method: "PATCH", body: { title } }),
  deleteThread: (id: string) => request<void>(`/threads/${id}`, { method: "DELETE" }),

  saved: () => request<Saved[]>("/saved"),
  save: (property: Saved["property"]) => request<Saved>("/saved", { method: "POST", body: { property } }),
  unsave: (propertyId: string) =>
    request<void>(`/saved/${encodeURIComponent(propertyId)}`, { method: "DELETE" }),

  downloadReport: (threadId: string, kind: ReportKind) =>
    download(`/threads/${threadId}/report?kind=${kind}`, `estatemind-${kind}-${threadId.slice(0, 8)}.pdf`),
};
