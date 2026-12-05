import { CatalogView } from "@/app/dashboard/catalog/catalog-view";
import { apiFetch } from "@/lib/api";
import type { SpecialtyWithConditions } from "@/lib/types";

export default async function CatalogPage() {
  const specialties = await apiFetch<SpecialtyWithConditions[]>(
    "/admin/specialties",
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Specialties &amp; Conditions
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage the clinic&apos;s medical catalog used for doctor profiles and
          WhatsApp patient triage.
        </p>
      </div>

      <CatalogView specialties={specialties} />
    </div>
  );
}
