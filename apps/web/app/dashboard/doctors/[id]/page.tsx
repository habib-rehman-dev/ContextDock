import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Mail, Phone } from "lucide-react";

import { DoctorActiveSwitch } from "@/app/dashboard/doctors/doctor-active-switch";
import { DoctorDetailTabs } from "@/app/dashboard/doctors/[id]/doctor-detail-tabs";
import { DoctorStatusBadge } from "@/components/status-badge";
import { ApiError, apiFetch, buildQuery } from "@/lib/api";
import { formatMoney, getInitials } from "@/lib/format";
import type {
  AppointmentAdminOut,
  AvailabilityOut,
  DoctorOut,
  Page,
  SpecialtyWithConditions,
  TimeOffOut,
} from "@/lib/types";
import { Avatar, AvatarFallback } from "@workspace/ui/components/avatar";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent } from "@workspace/ui/components/card";

function firstStr(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

const VALID_TABS = new Set([
  "profile",
  "schedule",
  "time-off",
  "appointments",
]);

export default async function DoctorDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const doctorId = Number(id);
  if (!Number.isInteger(doctorId) || doctorId <= 0) notFound();

  const sp = await searchParams;
  const rawTab = firstStr(sp.tab) ?? "profile";
  const initialTab = VALID_TABS.has(rawTab) ? rawTab : "profile";
  const includePast = firstStr(sp.include_past) === "true";

  let doctor: DoctorOut;
  try {
    doctor = await apiFetch<DoctorOut>(`/admin/doctors/${doctorId}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }

  const [specialties, availability, timeOff, appointments] = await Promise.all([
    apiFetch<SpecialtyWithConditions[]>("/admin/specialties"),
    apiFetch<AvailabilityOut[]>(`/admin/doctors/${doctorId}/availability`),
    apiFetch<TimeOffOut[]>(
      `/admin/doctors/${doctorId}/time-off${buildQuery({ include_past: includePast })}`,
    ),
    apiFetch<Page<AppointmentAdminOut>>(
      `/admin/appointments${buildQuery({ doctor_id: doctorId, page_size: 20 })}`,
    ),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/dashboard/doctors" />}
          nativeButton={false}
        >
          <ArrowLeft data-icon="inline-start" />
          Back to Doctors
        </Button>
      </div>

      {/* Doctor Header Summary Card */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <Avatar size="lg">
              <AvatarFallback>{getInitials(doctor.full_name)}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight">
                  {doctor.full_name}
                </h1>
                <Badge variant="outline">{doctor.specialty.name}</Badge>
                <DoctorStatusBadge isActive={doctor.is_active} />
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {doctor.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="size-3.5" />
                    {doctor.email}
                  </span>
                )}
                {doctor.phone && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="size-3.5" />
                    {doctor.phone}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" />
                  {doctor.slot_minutes} min slot · {doctor.timezone}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t pt-3 sm:border-t-0 sm:pt-0">
            <div className="flex flex-col sm:text-right">
              <span className="text-xs text-muted-foreground">
                Consultation Fee
              </span>
              <span className="text-lg font-semibold tabular-nums">
                {formatMoney(doctor.consultation_fee)}
              </span>
            </div>

            <div className="flex items-center gap-2 rounded-lg border px-3 py-2">
              <span className="text-xs font-medium">WhatsApp Visible</span>
              <DoctorActiveSwitch
                doctorId={doctor.id}
                doctorName={doctor.full_name}
                isActive={doctor.is_active}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <DoctorDetailTabs
        doctor={doctor}
        specialties={specialties}
        availability={availability}
        timeOff={timeOff}
        includePast={includePast}
        appointments={appointments}
        initialTab={initialTab}
      />
    </div>
  );
}
