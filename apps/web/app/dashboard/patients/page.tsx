import Link from "next/link";
import { CalendarDays, Users } from "lucide-react";

import { PatientsSearch } from "@/app/dashboard/patients/patients-search";
import { PaginationControls } from "@/components/pagination-controls";
import { apiFetch, buildQuery } from "@/lib/api";
import { formatDate, getInitials } from "@/lib/format";
import type { Page, PatientOut } from "@/lib/types";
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

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const search = firstStr(sp.search);
  const page = Math.max(1, Number(firstStr(sp.page) ?? "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(firstStr(sp.page_size) ?? "20") || 20),
  );

  const patients = await apiFetch<Page<PatientOut>>(
    `/admin/patients${buildQuery({ search, page, page_size: pageSize })}`,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Patients</h1>
        <p className="text-sm text-muted-foreground">
          Registered clinic patients and their WhatsApp booking history.
        </p>
      </div>

      <PatientsSearch currentSearch={search} total={patients.total} />

      <Card className="py-0">
        <CardContent className="p-0">
          {patients.items.length === 0 ? (
            <Empty className="py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Users />
                </EmptyMedia>
                <EmptyTitle>No patients found</EmptyTitle>
                <EmptyDescription>
                  {search
                    ? "No patients matched your search query."
                    : "Patients registered through the WhatsApp booking flow will appear here."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Patient</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Demographics</TableHead>
                    <TableHead>Registered</TableHead>
                    <TableHead>Appointments</TableHead>
                    <TableHead className="pr-4 text-right">History</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {patients.items.map((patient) => (
                    <TableRow key={patient.id}>
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-3">
                          <Avatar size="sm">
                            <AvatarFallback>
                              {getInitials(patient.full_name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex flex-col">
                            <span className="font-medium">
                              {patient.full_name}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {patient.email ?? "No email"}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {patient.phone}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div className="flex flex-col">
                          <span>{patient.gender ?? "—"}</span>
                          <span>
                            {patient.date_of_birth
                              ? `DOB: ${formatDate(patient.date_of_birth)}`
                              : "DOB: —"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(patient.created_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="tabular-nums">
                          {patient.appointments_count}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          render={
                            <Link
                              href={`/dashboard/appointments?patient_id=${patient.id}`}
                            />
                          }
                          nativeButton={false}
                        >
                          <CalendarDays data-icon="inline-start" />
                          Appointments
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <PaginationControls
                page={patients.page}
                pageSize={patients.page_size}
                total={patients.total}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
