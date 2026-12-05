import Link from "next/link";
import { CalendarDays } from "lucide-react";

import { AppointmentsFilters } from "@/app/dashboard/appointments/appointments-filters";
import { AppointmentStatusActions } from "@/components/appointment-status-actions";
import { PaginationControls } from "@/components/pagination-controls";
import { AppointmentStatusBadge } from "@/components/status-badge";
import { apiFetch, buildQuery } from "@/lib/api";
import { formatDate, formatMoney, formatTimeRange } from "@/lib/format";
import type {
  AppointmentAdminOut,
  AppointmentStatus,
  DoctorOut,
  Page,
} from "@/lib/types";
import { Card, CardContent } from "@workspace/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";

function firstStr(
  val: string | string[] | undefined,
): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

const VALID_STATUSES = new Set<AppointmentStatus>([
  "booked",
  "cancelled",
  "completed",
  "no_show",
]);

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const search = firstStr(sp.search);
  const rawStatus = firstStr(sp.status);
  const status =
    rawStatus && VALID_STATUSES.has(rawStatus as AppointmentStatus)
      ? (rawStatus as AppointmentStatus)
      : undefined;
  const doctorId = firstStr(sp.doctor_id);
  const patientId = firstStr(sp.patient_id);
  const dateFrom = firstStr(sp.date_from);
  const dateTo = firstStr(sp.date_to);
  const ascending = firstStr(sp.ascending) === "true";
  const page = Math.max(1, Number(firstStr(sp.page) ?? "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(firstStr(sp.page_size) ?? "20") || 20),
  );

  const [appointments, doctors] = await Promise.all([
    apiFetch<Page<AppointmentAdminOut>>(
      `/admin/appointments${buildQuery({
        search,
        status,
        doctor_id: doctorId,
        patient_id: patientId,
        date_from: dateFrom,
        date_to: dateTo,
        ascending,
        page,
        page_size: pageSize,
      })}`,
    ),
    apiFetch<DoctorOut[]>("/admin/doctors"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Appointments</h1>
        <p className="text-sm text-muted-foreground">
          Search, filter, and update appointment statuses across all doctors
          and patients.
        </p>
      </div>

      <AppointmentsFilters
        doctors={doctors}
        current={{
          search,
          status,
          doctor_id: doctorId,
          patient_id: patientId,
          date_from: dateFrom,
          date_to: dateTo,
          ascending,
        }}
      />

      <Card className="py-0">
        <CardContent className="p-0">
          {appointments.items.length === 0 ? (
            <Empty className="py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CalendarDays />
                </EmptyMedia>
                <EmptyTitle>No matching appointments</EmptyTitle>
                <EmptyDescription>
                  Try clearing filters or broadening your date range.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Date &amp; Time</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Visit Reason</TableHead>
                    <TableHead>Fee</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {appointments.items.map((appt) => (
                    <TableRow key={appt.id}>
                      <TableCell className="pl-4">
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {formatDate(appt.start_at)}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {formatTimeRange(appt.start_at, appt.end_at)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <Link
                            href={`/dashboard/appointments?patient_id=${appt.patient.id}`}
                            className="font-medium hover:underline"
                          >
                            {appt.patient.full_name}
                          </Link>
                          <span className="font-mono text-xs text-muted-foreground">
                            {appt.patient.phone}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/dashboard/doctors/${appt.doctor.id}`}
                          className="font-medium hover:underline"
                        >
                          {appt.doctor.full_name}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-56">
                        <div className="flex flex-col gap-0.5">
                          <span className="truncate text-sm">
                            {appt.reason ?? "—"}
                          </span>
                          {appt.cancel_reason && (
                            <span className="truncate text-xs text-destructive">
                              Cancel note: {appt.cancel_reason}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatMoney(appt.fee_charged)}
                      </TableCell>
                      <TableCell>
                        <AppointmentStatusBadge status={appt.status} />
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <AppointmentStatusActions appointment={appt} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <PaginationControls
                page={appointments.page}
                pageSize={appointments.page_size}
                total={appointments.total}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
