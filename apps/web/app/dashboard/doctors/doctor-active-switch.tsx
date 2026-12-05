"use client";

import { useTransition } from "react";

import { updateDoctorAction } from "@/app/dashboard/actions";
import { Switch } from "@workspace/ui/components/switch";
import { toast } from "@workspace/ui/components/toast";

export function DoctorActiveSwitch({
  doctorId,
  doctorName,
  isActive,
}: {
  doctorId: number;
  doctorName: string;
  isActive: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function onToggle(next: boolean) {
    startTransition(async () => {
      const res = await updateDoctorAction(doctorId, { is_active: next });
      if (!res.ok) {
        toast.add({
          type: "error",
          title: "Could not update status",
          description: res.error,
        });
        return;
      }
      toast.add({
        type: "success",
        title: `${doctorName} is now ${next ? "active" : "inactive"}`,
      });
    });
  }

  return (
    <Switch
      checked={isActive}
      disabled={isPending}
      aria-label={`Toggle active status for ${doctorName}`}
      onCheckedChange={onToggle}
    />
  );
}
