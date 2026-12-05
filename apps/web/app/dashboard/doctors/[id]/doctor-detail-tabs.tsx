"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CalendarDays,
  CalendarOff,
  UserCog,
} from "lucide-react";

import { AvailabilityEditor } from "@/app/dashboard/doctors/[id]/availability-editor";
import { TimeOffManager } from "@/app/dashboard/doctors/[id]/time-off-manager";
import { AppointmentStatusActions } from "@/components/appointment-status-actions";
import { DoctorForm } from "@/components/doctor-form";
import { AppointmentStatusBadge } from "@/components/status-badge";
import { formatDate, formatMoney, formatTimeRange } from "@/lib/format";
import type {
  AppointmentAdminOut,
  AvailabilityOut,
  DoctorOut,
  Page,
  SpecialtyWithConditions,
  TimeOffOut,
} from "@/lib/types";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";

export function DoctorDetailTabs({
  doctor,
  specialties,
  availability,
  timeOff,
  includePast,
  appointments,
  initialTab,
}: {
  doctor: DoctorOut;
  specialties: SpecialtyWithConditions[];
  availability: AvailabilityOut[];
  timeOff: TimeOffOut[];
  includePast: boolean;
  appointments: Page<AppointmentAdminOut>;
  initialTab: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function onTabChange(tab: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (tab === "profile") {
      next.delete("tab");
    } else {
      next.set("tab", tab);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <Tabs value={initialTab} onValueChange={onTabChange} className="gap-4">
      <TabsList>
        <TabsTrigger value="profile">
          <UserCog />
          Profile &amp; Conditions
        </TabsTrigger>
        <TabsTrigger value="schedule">
          <CalendarClock />
          Weekly Schedule ({availability.length})
        </TabsTrigger>
        <TabsTrigger value="time-off">
          <CalendarOff />
          Time Off ({timeOff.length})
        </TabsTrigger>
        <TabsTrigger value="appointments">
          <CalendarDays />
          Appointments ({appointments.total})
        </TabsTrigger>
      </TabsList>

      <TabsContent value="profile">
        <Card>
          <CardHeader>
            <CardTitle>Doctor Profile &amp; Conditions</CardTitle>
            <CardDescription>
              Edit fee, slot length, specialty, conditions treated, and WhatsApp
              booking visibility.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DoctorForm
              specialties={specialties}
              doctor={doctor}
              onSuccess={() => router.refresh()}
            />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="schedule">
        <AvailabilityEditor
          doctorId={doctor.id}
          timezone={doctor.timezone}
          initialBlocks={availability}
        />
      </TabsContent>

      <TabsContent value="time-off">
        <TimeOffManager
          doctorId={doctor.id}
          doctorTimezone={doctor.timezone}
          items={timeOff}
          includePast={includePast}
        />
      </TabsContent>

      <TabsContent value="appointments">
        <Card>
          <CardHeader>
            <CardTitle>Recent Appointments</CardTitle>
            <CardDescription>
              Latest {appointments.items.length} of {appointments.total}{" "}
              appointments for {doctor.full_name}.
            </CardDescription>
            <CardAction>
              <Button
                size="sm"
                variant="outline"
                render={
                  <Link
                    href={`/dashboard/appointments?doctor_id=${doctor.id}`}
                  />
                }
                nativeButton={false}
              >
                Open in Appointments
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {appointments.items.length === 0 ? (
              <Empty className="border py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <CalendarDays />
                  </EmptyMedia>
                  <EmptyTitle>No appointments yet</EmptyTitle>
                  <EmptyDescription>
                    Bookings with this doctor will appear here.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date &amp; Time</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Fee</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {appointments.items.map((appt) => (
                    <TableRow key={appt.id}>
                      <TableCell>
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
                          <span className="font-medium">
                            {appt.patient.full_name}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {appt.patient.phone}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-52 truncate text-muted-foreground">
                        {appt.reason ?? "—"}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatMoney(appt.fee_charged)}
                      </TableCell>
                      <TableCell>
                        <AppointmentStatusBadge status={appt.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <AppointmentStatusActions appointment={appt} compact />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
