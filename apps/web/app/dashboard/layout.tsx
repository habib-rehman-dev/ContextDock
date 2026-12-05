import type { ReactNode } from "react";

import { DashboardShell } from "@/components/dashboard-shell";
import { requireAdmin } from "@/lib/session";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireAdmin();
  return <DashboardShell user={user}>{children}</DashboardShell>;
}
