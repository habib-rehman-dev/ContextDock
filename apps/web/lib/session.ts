import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ApiError, apiFetch } from "@/lib/api";
import { TOKEN_COOKIE } from "@/lib/constants";
import type { AdminUser } from "@/lib/types";

/** Who is logged in? null = nobody (no cookie, or the token is invalid/expired).
 *  cache(): called many times during one page render, it only hits the backend once. */
export const getCurrentUser = cache(async (): Promise<AdminUser | null> => {
  if (!(await cookies()).has(TOKEN_COOKIE)) return null;
  try {
    return await apiFetch<AdminUser>("/admin/auth/me", {}, { on401: "throw" });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
});

/** Use at the top of protected pages/layouts: returns the admin or redirects to /login. */
export async function requireAdmin(): Promise<AdminUser> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") redirect("/login");
  return user;
}