import "server-only"; // build error if a client component ever imports this file
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { TOKEN_COOKIE } from "@/lib/constants";

export const API_URL = process.env.API_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// FastAPI sends `detail` as a string, or as a list of problems for validation errors (422)
function detailToMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        if (!d) return "Invalid value";
        const loc = Array.isArray(d.loc)
          ? d.loc.filter((p: unknown) => p !== "body").join(".")
          : "";
        return loc ? `${loc}: ${d.msg ?? "Invalid value"}` : (d.msg ?? "Invalid value");
      })
      .join("; ");
  }
  return fallback;
}

export function buildQuery(
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      qs.set(key, String(value));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

type Options = { on401?: "redirect" | "throw" };

/** Call the FastAPI backend from the server, attaching the admin's token. */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  { on401 = "redirect" }: Options = {},
): Promise<T> {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
    cache: "no-store", // admin data must always be fresh
  });

  // Token expired or invalid: send the person to the login page
  if (res.status === 401 && on401 === "redirect") redirect("/login");

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, detailToMessage(body?.detail, res.statusText));
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
