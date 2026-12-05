import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Stethoscope,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";

import { AppointmentStatusActions } from "@/components/appointment-status-actions";
import { DailyAppointmentsChart } from "@/components/overview-charts";
import { AppointmentStatusBadge } from "@/components/status-badge";
import { apiFetch, buildQuery } from "@/lib/api";
import {
  formatMoney,
  formatTimeRange,
  getClinicTodayDateString,
  getInitials,
} from "@/lib/format";
import type {
  AppointmentAdminOut,
  Page,
  StatsOverview,
} from "@/lib/types";
import { Avatar, AvatarFallback } from "@workspace/ui/components/avatar";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  Empty,
  EmptyContent,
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

export default async function OverviewPage() {
  const today = getClinicTodayDateString();
  const [stats, todayQueue] = await Promise.all([
    apiFetch<StatsOverview>("/admin/stats/overview"),
    apiFetch<Page<AppointmentAdminOut>>(
      `/admin/appointments${buildQuery({
        date_from: today,
        date_to: today,
        ascending: true,
        page_size: 8,
      })}`,
    ),
  ]);

  const totalLast30 =
    stats.completed_last_30_days +
    stats.cancelled_last_30_days +
    stats.no_show_last_30_days;
  const completionRate =
    totalLast30 > 0
      ? Math.round((stats.completed_last_30_days / totalLast30) * 100)
      : 0;
  const maxDoctorLoad = Math.max(
    1,
    ...stats.busiest_doctors.map((d) => d.appointments),
  );

  const kpis = [
    {
      label: "Today's Appointments",
      value: stats.today_total,
      hint: `${stats.today_booked} awaiting completion`,
      icon: CalendarCheck2,
    },
    {
      label: "Next 7 Days",
      value: stats.upcoming_7_days,
      hint: "Confirmed booked visits",
      icon: CalendarClock,
    },
    {
      label: "Completed (30d)",
      value: stats.completed_last_30_days,
      hint: `${completionRate}% completion rate`,
      icon: CheckCircle2,
    },
    {
      label: "Revenue (30d)",
      value: formatMoney(stats.completed_fees_last_30_days),
      hint: `From ${stats.completed_last_30_days} completed visits`,
      icon: Wallet,
    },
    {
      label: "Cancelled / No-Show (30d)",
      value: `${stats.cancelled_last_30_days} / ${stats.no_show_last_30_days}`,
      hint: "Cancelled vs missed visits",
      icon: XCircle,
    },
    {
      label: "Patients & Active Doctors",
      value: `${stats.total_patients} / ${stats.active_doctors}`,
      hint: `${stats.new_patients_last_30_days} new patients in 30d`,
      icon: Users,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Clinic Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Live bookings, doctor utilization, and clinic-wide metrics in
            Asia/Karachi time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            render={<Link href="/dashboard/doctors" />}
            nativeButton={false}
          >
            <Stethoscope data-icon="inline-start" />
            Manage Doctors
          </Button>
          <Button
            render={<Link href="/dashboard/appointments" />}
            nativeButton={false}
          >
            <CalendarDays data-icon="inline-start" />
            All Appointments
          </Button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map(({ label, value, hint, icon: Icon }) => (
          <Card key={label}>
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardAction>
                <div className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Icon className="size-4" />
                </div>
              </CardAction>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {value}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {hint}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts & Busiest Doctors */}
      <div className="grid gap-4 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>14-Day Appointment Volume</CardTitle>
            <CardDescription>
              Non-cancelled appointments per clinic-local day over the last two
              weeks.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DailyAppointmentsChart data={stats.daily_counts} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Busiest Doctors (30d)</CardTitle>
            <CardDescription>
              Booked and completed appointments in the last 30 days.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {stats.busiest_doctors.length === 0 ? (
              <Empty className="border py-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Stethoscope />
                  </EmptyMedia>
                  <EmptyTitle>No activity yet</EmptyTitle>
                  <EmptyDescription>
                    Doctor load will appear once patients book appointments.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="flex flex-col gap-4">
                {stats.busiest_doctors.map((doc) => {
                  const pct = Math.round(
                    (doc.appointments / maxDoctorLoad) * 100,
                  );
                  return (
                    <div key={doc.doctor_id} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <Link
                          href={`/dashboard/doctors/${doc.doctor_id}`}
                          className="flex items-center gap-2 font-medium hover:underline"
                        >
                          <Avatar size="sm">
                            <AvatarFallback>
                              {getInitials(doc.doctor_name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate">{doc.doctor_name}</span>
                        </Link>
                        <Badge variant="secondary" className="tabular-nums">
                          {doc.appointments}
                        </Badge>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
          <CardFooter className="justify-between text-xs text-muted-foreground">
            <span>Top 5 doctors</span>
            <Link
              href="/dashboard/doctors"
              className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
            >
              View directory
              <ArrowRight className="size-3" />
            </Link>
          </CardFooter>
        </Card>
      </div>

      {/* Today's Queue */}
      <Card>
        <CardHeader>
          <CardTitle>Today&apos;s Schedule Queue</CardTitle>
          <CardDescription>
            {todayQueue.total} appointment{todayQueue.total === 1 ? "" : "s"}{" "}
            scheduled for today ({today}).
          </CardDescription>
          <CardAction>
            <Button
              size="sm"
              variant="outline"
              render={
                <Link
                  href={`/dashboard/appointments?date_from=${today}&date_to=${today}&ascending=true`}
                />
              }
              nativeButton={false}
            >
              View full day
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {todayQueue.items.length === 0 ? (
            <Empty className="border py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CalendarDays />
                </EmptyMedia>
                <EmptyTitle>No appointments today</EmptyTitle>
                <EmptyDescription>
                  Bookings created via the WhatsApp assistant for today will
                  show up here.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link href="/dashboard/appointments" />}
                  nativeButton={false}
                >
                  Browse all appointments
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead>Doctor</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Fee</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {todayQueue.items.map((appt) => (
                  <TableRow key={appt.id}>
                    <TableCell className="font-mono text-xs">
                      {formatTimeRange(appt.start_at, appt.end_at)}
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
                    <TableCell>
                      <Link
                        href={`/dashboard/doctors/${appt.doctor.id}`}
                        className="hover:underline"
                      >
                        {appt.doctor.full_name}
                      </Link>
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
    </div>
  );
}
