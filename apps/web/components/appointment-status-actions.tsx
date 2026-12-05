"use client";

import { useState, useTransition } from "react";
import {
  CheckCircle2,
  MoreHorizontal,
  UserX,
  XCircle,
} from "lucide-react";

import { updateAppointmentStatusAction } from "@/app/dashboard/actions";
import { formatDateTime } from "@/lib/format";
import type { AppointmentAdminOut } from "@/lib/types";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { toast } from "@workspace/ui/components/toast";

export function AppointmentStatusActions({
  appointment,
  compact = false,
}: {
  appointment: AppointmentAdminOut;
  compact?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  if (appointment.status !== "booked") {
    return (
      <span className="text-xs text-muted-foreground">
        {appointment.cancel_reason ? "Reason logged" : "Closed"}
      </span>
    );
  }

  const isFuture = new Date(appointment.start_at).getTime() > Date.now();

  function runStatusChange(
    status: "completed" | "no_show" | "cancelled",
    reason?: string,
  ) {
    startTransition(async () => {
      const res = await updateAppointmentStatusAction(appointment.id, {
        status,
        cancel_reason: reason?.trim() ? reason.trim() : null,
      });

      if (!res.ok) {
        toast.add({
          type: "error",
          title: "Could not update appointment",
          description: res.error,
        });
        return;
      }

      const label =
        status === "completed"
          ? "marked completed"
          : status === "no_show"
            ? "marked as no-show"
            : "cancelled";
      toast.add({
        type: "success",
        title: `Appointment ${label}`,
        description: `${appointment.patient.full_name} with ${appointment.doctor.full_name}`,
      });
      setCancelOpen(false);
      setCancelReason("");
    });
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        {!compact && !isFuture && (
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => runStatusChange("completed")}
          >
            {isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <CheckCircle2 data-icon="inline-start" />
            )}
            Complete
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={isPending}
                aria-label="Appointment actions"
              />
            }
          >
            {isPending ? <Spinner /> : <MoreHorizontal />}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Update status</DropdownMenuLabel>
              <DropdownMenuItem
                disabled={isFuture || isPending}
                onClick={() => runStatusChange("completed")}
              >
                <CheckCircle2 />
                <div className="flex flex-col">
                  <span>Mark Completed</span>
                  {isFuture && (
                    <span className="text-xs text-muted-foreground">
                      Available after start time
                    </span>
                  )}
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={isFuture || isPending}
                onClick={() => runStatusChange("no_show")}
              >
                <UserX />
                <div className="flex flex-col">
                  <span>Mark No-Show</span>
                  {isFuture && (
                    <span className="text-xs text-muted-foreground">
                      Available after start time
                    </span>
                  )}
                </div>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                variant="destructive"
                disabled={isPending}
                onClick={() => setCancelOpen(true)}
              >
                <XCircle />
                <span>Cancel Appointment</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel appointment</DialogTitle>
            <DialogDescription>
              Cancelling{" "}
              <span className="font-medium text-foreground">
                {appointment.patient.full_name}
              </span>{" "}
              with{" "}
              <span className="font-medium text-foreground">
                {appointment.doctor.full_name}
              </span>{" "}
              on {formatDateTime(appointment.start_at)}.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`cancel-reason-${appointment.id}`}>
                Cancellation reason (optional)
              </FieldLabel>
              <Textarea
                id={`cancel-reason-${appointment.id}`}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="e.g. Doctor unavailable, rescheduled by patient request..."
              />
              <FieldDescription>
                Leave blank to record &quot;Cancelled by the clinic&quot;.
              </FieldDescription>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => setCancelOpen(false)}
            >
              Keep appointment
            </Button>
            <Button
              variant="destructive"
              disabled={isPending}
              onClick={() => runStatusChange("cancelled", cancelReason)}
            >
              {isPending && <Spinner data-icon="inline-start" />}
              Confirm cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
