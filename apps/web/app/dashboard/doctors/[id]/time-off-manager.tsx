"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarOff,
  Plus,
  Trash2,
} from "lucide-react";

import {
  addTimeOffAction,
  deleteTimeOffAction,
} from "@/app/dashboard/actions";
import {
  formatDateTime,
  localDateTimeToOffsetIso,
} from "@/lib/format";
import type { TimeOffOut } from "@/lib/types";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Badge } from "@workspace/ui/components/badge";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Spinner } from "@workspace/ui/components/spinner";
import { Switch } from "@workspace/ui/components/switch";
import { toast } from "@workspace/ui/components/toast";

export function TimeOffManager({
  doctorId,
  doctorTimezone,
  items,
  includePast,
}: {
  doctorId: number;
  doctorTimezone: string;
  items: TimeOffOut[];
  includePast: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [addOpen, setAddOpen] = useState(false);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictCount, setConflictCount] = useState<number>(0);

  function toggleIncludePast(checked: boolean) {
    const next = new URLSearchParams(searchParams.toString());
    next.set("tab", "time-off");
    if (checked) {
      next.set("include_past", "true");
    } else {
      next.delete("include_past");
    }
    router.push(`${pathname}?${next.toString()}`);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!startAt || !endAt) {
      setFormError("Select both start and end date/time.");
      return;
    }

    let startIso: string;
    let endIso: string;
    try {
      startIso = localDateTimeToOffsetIso(startAt, doctorTimezone);
      endIso = localDateTimeToOffsetIso(endAt, doctorTimezone);
    } catch {
      setFormError("Invalid date/time format.");
      return;
    }

    if (new Date(endIso) <= new Date(startIso)) {
      setFormError("End time must be after start time.");
      return;
    }

    startTransition(async () => {
      const res = await addTimeOffAction(doctorId, {
        start_at: startIso,
        end_at: endIso,
        reason: reason.trim() || null,
      });

      if (!res.ok) {
        setFormError(res.error);
        toast.add({
          type: "error",
          title: "Could not add time off",
          description: res.error,
        });
        return;
      }

      const conflicts = res.data.conflicting_booked_appointments;
      setConflictCount(conflicts);
      setAddOpen(false);
      setStartAt("");
      setEndAt("");
      setReason("");
      toast.add({
        type: conflicts > 0 ? "warning" : "success",
        title: "Time off added",
        description:
          conflicts > 0
            ? `${conflicts} booked appointment(s) fall inside this leave.`
            : "Future slots during this window are now blocked.",
      });
    });
  }

  function handleDelete(timeOffId: number) {
    startTransition(async () => {
      const res = await deleteTimeOffAction(doctorId, timeOffId);
      if (!res.ok) {
        toast.add({
          type: "error",
          title: "Could not remove time off",
          description: res.error,
        });
        return;
      }
      toast.add({
        type: "success",
        title: "Time off removed",
      });
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {conflictCount > 0 && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>
            {conflictCount} conflicting booked appointment
            {conflictCount === 1 ? "" : "s"}
          </AlertTitle>
          <AlertDescription>
            Time off was saved, but existing booked appointments overlap with
            this leave window. Review and cancel or reschedule them.
          </AlertDescription>
          <AlertAction>
            <Button
              size="sm"
              variant="outline"
              render={
                <Link
                  href={`/dashboard/appointments?doctor_id=${doctorId}&status=booked`}
                />
              }
              nativeButton={false}
            >
              Review bookings
            </Button>
          </AlertAction>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Time Off &amp; Leaves</CardTitle>
          <CardDescription>
            Block specific dates or hours in {doctorTimezone} (vacations,
            conferences, emergencies).
          </CardDescription>
          <CardAction>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Switch
                  id="include-past"
                  checked={includePast}
                  onCheckedChange={toggleIncludePast}
                />
                <Label htmlFor="include-past" className="text-xs font-normal">
                  Show past
                </Label>
              </div>

              <Dialog open={addOpen} onOpenChange={setAddOpen}>
                <DialogTrigger render={<Button size="sm" />}>
                  <Plus data-icon="inline-start" />
                  Add Time Off
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>Schedule Time Off</DialogTitle>
                    <DialogDescription>
                      Times are recorded in {doctorTimezone}. Any overlapping
                      booked appointments will be flagged.
                    </DialogDescription>
                  </DialogHeader>

                  <form onSubmit={handleAdd} className="flex flex-col gap-4">
                    {formError && (
                      <Alert variant="destructive">
                        <AlertTriangle />
                        <AlertDescription>{formError}</AlertDescription>
                      </Alert>
                    )}

                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="leave-start">Starts at</FieldLabel>
                        <Input
                          id="leave-start"
                          type="datetime-local"
                          value={startAt}
                          onChange={(e) => setStartAt(e.target.value)}
                          required
                        />
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="leave-end">Ends at</FieldLabel>
                        <Input
                          id="leave-end"
                          type="datetime-local"
                          value={endAt}
                          onChange={(e) => setEndAt(e.target.value)}
                          required
                        />
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="leave-reason">
                          Reason (optional)
                        </FieldLabel>
                        <Input
                          id="leave-reason"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          maxLength={255}
                          placeholder="e.g. Annual leave, Medical conference"
                        />
                      </Field>
                    </FieldGroup>

                    <DialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => setAddOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={isPending}>
                        {isPending && <Spinner data-icon="inline-start" />}
                        Save Time Off
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </CardAction>
        </CardHeader>

        <CardContent>
          {items.length === 0 ? (
            <Empty className="border py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CalendarOff />
                </EmptyMedia>
                <EmptyTitle>No scheduled time off</EmptyTitle>
                <EmptyDescription>
                  {includePast
                    ? "This doctor has no past or upcoming leave entries."
                    : "This doctor has no upcoming leave entries."}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAddOpen(true)}
                >
                  <Plus data-icon="inline-start" />
                  Add Time Off
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <div className="flex flex-col divide-y rounded-lg border">
              {items.map((item) => {
                const ended = new Date(item.end_at).getTime() < Date.now();
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 p-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">
                          {formatDateTime(item.start_at, doctorTimezone)} —{" "}
                          {formatDateTime(item.end_at, doctorTimezone)}
                        </span>
                        {ended && <Badge variant="outline">Past</Badge>}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {item.reason ?? "No reason specified"}
                      </span>
                    </div>

                    <AlertDialog>
                      <AlertDialogTrigger
                        render={
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={isPending}
                          />
                        }
                      >
                        <Trash2 data-icon="inline-start" />
                        Remove
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>
                            Remove this time-off entry?
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            Slots between{" "}
                            {formatDateTime(item.start_at, doctorTimezone)} and{" "}
                            {formatDateTime(item.end_at, doctorTimezone)} will
                            become bookable again according to the weekly
                            schedule.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            variant="destructive"
                            onClick={() => handleDelete(item.id)}
                          >
                            Remove
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
