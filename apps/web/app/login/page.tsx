import { redirect } from "next/navigation";

import { LoginForm } from "@/app/login/login-form";
import { getCurrentUser } from "@/lib/session";

export default async function LoginPage() {
  // Already signed in with a VALID token? Skip the form.
  // (We check with the backend, not just the cookie, or an expired cookie would loop forever.)
  const user = await getCurrentUser();
  if (user?.role === "admin") redirect("/dashboard");

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <LoginForm />
    </main>
  );
}