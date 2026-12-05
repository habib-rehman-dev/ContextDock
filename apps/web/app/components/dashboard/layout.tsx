import type { ReactNode } from "react";
import { LogOut } from "lucide-react";

import { logoutAction } from "@/app/login/actions";
import { SidebarNav } from "@/app/components/dashboard/sidebar-nav";
import { Button } from "@workspace/ui/components/button"
import { requireAdmin } from "@/lib/session";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  // THE real protection: asks the backend who this is, and redirects to /login if invalid
  const user = await requireAdmin();

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col border-r p-4 md:flex">
        <div className="mb-6 px-3 text-lg font-semibold">Clinic admin</div>
        <SidebarNav />

        <div className="mt-auto space-y-2 border-t pt-4">
          <div className="px-3 text-sm">
            <p className="font-medium">{user.full_name}</p>
            <p className="truncate text-neutral-500">{user.email}</p>
          </div>
          <form action={logoutAction}>
            <Button type="submit" variant="ghost" className="w-full justify-start gap-2">
              <LogOut className="size-4" />
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}