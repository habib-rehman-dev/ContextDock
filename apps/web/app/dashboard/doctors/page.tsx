import Link from "next/link";
import { CalendarClock, Settings2, Stethoscope } from "lucide-react";

import { DoctorActiveSwitch } from "@/app/dashboard/doctors/doctor-active-switch";
import { DoctorsToolbar } from "@/app/dashboard/doctors/doctors-toolbar";
import { DoctorStatusBadge } from "@/components/status-badge";
import { apiFetch, buildQuery } from "@/lib/api";
import { formatMoney, getInitials } from "@/lib/format";
import type { DoctorOut, SpecialtyWithConditions } from "@/lib/types";
import { Avatar, AvatarFallback } from "@workspace/ui/components/avatar";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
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

function firstStr(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export default async function DoctorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const search = firstStr(sp.search);
  const rawActive = firstStr(sp.is_active);
  const isActive =
    rawActive === "true" ? true : rawActive === "false" ? false : undefined;

  const [doctors, specialties] = await Promise.all([
    apiFetch<DoctorOut[]>(
      `/admin/doctors${buildQuery({ search, is_active: isActive })}`,
    ),
    apiFetch<SpecialtyWithConditions[]>("/admin/specialties"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Doctors</h1>
        <p className="text-sm text-muted-foreground">
          Manage clinic doctors, consultation fees, weekly availability, and
          time off.
        </p>
      </div>

      <DoctorsToolbar
        specialties={specialties}
        currentSearch={search}
        currentActive={rawActive}
      />

      <Card className="py-0">
        <CardContent className="p-0">
          {doctors.length === 0 ? (
            <Empty className="py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Stethoscope />
                </EmptyMedia>
                <EmptyTitle>No doctors found</EmptyTitle>
                <EmptyDescription>
                  Adjust your filters or add a new doctor to the clinic.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Doctor</TableHead>
                  <TableHead>Specialty &amp; Conditions</TableHead>
                  <TableHead>Fee &amp; Slot</TableHead>
                  <TableHead>Experience</TableHead>
                  <TableHead>Agent Visibility</TableHead>
                  <TableHead className="pr-4 text-right">Manage</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {doctors.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <Avatar>
                          <AvatarFallback>
                            {getInitials(doc.full_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                          <Link
                            href={`/dashboard/doctors/${doc.id}`}
                            className="font-medium hover:underline"
                          >
                            {doc.full_name}
                          </Link>
                          <span className="text-xs text-muted-foreground">
                            {doc.email ?? doc.phone ?? "No contact info"}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <Badge variant="outline">{doc.specialty.name}</Badge>
                        {doc.conditions.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {doc.conditions.slice(0, 3).map((c) => (
                              <Badge key={c.id} variant="secondary">
                                {c.name}
                              </Badge>
                            ))}
                            {doc.conditions.length > 3 && (
                              <Badge variant="ghost">
                                +{doc.conditions.length - 3} more
                              </Badge>
                            )}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium tabular-nums">
                          {formatMoney(doc.consultation_fee)}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {doc.slot_minutes} min · {doc.timezone}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {doc.experience_years != null
                        ? `${doc.experience_years} yrs`
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <DoctorActiveSwitch
                          doctorId={doc.id}
                          doctorName={doc.full_name}
                          isActive={doc.is_active}
                        />
                        <DoctorStatusBadge isActive={doc.is_active} />
                      </div>
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          render={
                            <Link
                              href={`/dashboard/doctors/${doc.id}?tab=schedule`}
                            />
                          }
                          nativeButton={false}
                        >
                          <CalendarClock data-icon="inline-start" />
                          Schedule
                        </Button>
                        <Button
                          size="sm"
                          render={<Link href={`/dashboard/doctors/${doc.id}`} />}
                          nativeButton={false}
                        >
                          <Settings2 data-icon="inline-start" />
                          Manage
                        </Button>
                      </div>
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
