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
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "message" in detail) return String(detail.message);
  if (Array.isArray(detail) && detail[0]?.msg) {
    const field = detail[0].loc?.at(-1);
    return field ? `${field}: ${detail[0].msg}` : detail[0].msg;
  }
  if (status === 502) return "The assistant is busy right now. Please try again in a few seconds.";
  return `Something went wrong (error ${status}).`;
}

// ---------- request ----------
type Options = { method?: string; body?: unknown };

export async function request<T>(path: string, { method = "GET", body }: Options = {}): Promise<T> {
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
  return (res.status === 204 ? undefined : await res.json()) as T;
}

// ---------- endpoints ----------
export const api = {
  signup: (email: string, name: string, password: string) =>
    request<TokenOut>("/auth/signup", { method: "POST", body: { email, name, password } }),
  login: (email: string, password: string) =>
    request<TokenOut>("/auth/login", { method: "POST", body: { email, password } }),
  me: () => request<User>("/auth/me"),
};
