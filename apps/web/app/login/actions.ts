"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { API_URL } from "@/lib/api";
import { TOKEN_COOKIE } from "@/lib/constants";

export type LoginState = { error?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  let res: Response;
  try {
    res = await fetch(`${API_URL}/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    });
  } catch {
    return { error: "Cannot reach the server. Please try again." };
  }

  if (res.status === 401) return { error: "Invalid email or password." };
  if (!res.ok) return { error: "Something went wrong. Please try again." };

  const data: { access_token: string; expires_in: number } = await res.json();

  // The token goes into an httpOnly cookie: JavaScript in the browser can never read it
  (await cookies()).set(TOKEN_COOKIE, data.access_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production", // HTTPS-only in production
    sameSite: "lax",
    path: "/",
    maxAge: data.expires_in,
  });

  redirect("/dashboard"); // redirect() throws internally, so it stays OUTSIDE the try/catch
}

export async function logoutAction(): Promise<void> {
  (await cookies()).delete(TOKEN_COOKIE);
  redirect("/login");
}