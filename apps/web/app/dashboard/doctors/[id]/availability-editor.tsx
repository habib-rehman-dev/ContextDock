"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Check, Copy, Plus, Trash2 } from "lucide-react";

import { replaceAvailabilityAction } from "@/app/dashboard/actions";
import { trimTimeSeconds, WEEKDAYS } from "@/lib/format";
import type { AvailabilityBlock, AvailabilityOut } from "@/lib/types";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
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
import { Input } from "@workspace/ui/components/input";
import { Spinner } from "@workspace/ui/components/spinner";
import { toast } from "@workspace/ui/components/toast";

type EditableBlock = {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
};

function toEditable(rows: AvailabilityOut[]): EditableBlock[] {
  return rows.map((r, i) => ({
    id: `${r.id}-${i}`,
    day_of_week: r.day_of_week,
    start_time: trimTimeSeconds(r.start_time),
    end_time: trimTimeSeconds(r.end_time),
  }));
}

function validateBlocks(blocks: EditableBlock[]): string | null {
  const byDay = new Map<number, EditableBlock[]>();
  for (const b of blocks) {
    if (!b.start_time || !b.end_time) {
      return "Every shift must have both a start and end time.";
    }
    if (b.end_time <= b.start_time) {
      const dayLabel =
        WEEKDAYS.find((w) => w.day === b.day_of_week)?.label ?? "Day";
      return `${dayLabel}: end time (${b.end_time}) must be after start time (${b.start_time}).`;
    }
    const list = byDay.get(b.day_of_week) ?? [];
    list.push(b);
    byDay.set(b.day_of_week, list);
  }

  for (const [day, list] of byDay.entries()) {
    const sorted = [...list].sort((a, b) =>
      a.start_time.localeCompare(b.start_time),
    );
    for (let i = 0; i < sorted.length - 1; i++) {
      const curr = sorted[i]!;
      const next = sorted[i + 1]!;
      if (next.start_time < curr.end_time) {
        const dayLabel = WEEKDAYS.find((w) => w.day === day)?.label ?? "Day";
        return `${dayLabel}: shifts ${curr.start_time}–${curr.end_time} and ${next.start_time}–${next.end_time} overlap.`;
      }
    }
  }
  return null;
}

export function AvailabilityEditor({
  doctorId,
  timezone,
  initialBlocks,
}: {
  doctorId: number;
  timezone: string;
  initialBlocks: AvailabilityOut[];
}) {
  const [blocks, setBlocks] = useState<EditableBlock[]>(() =>
    toEditable(initialBlocks),
  );
  const [isPending, startTransition] = useTransition();
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addShift(day: number) {
    const dayBlocks = blocks.filter((b) => b.day_of_week === day);
    const last = dayBlocks[dayBlocks.length - 1];
    const defaultStart = last
      ? last.end_time < "17:00"
        ? "17:00"
        : "18:00"
      : "09:00";
    const defaultEnd = defaultStart === "09:00" ? "13:00" : "20:00";

    setBlocks((prev) => [
      ...prev,
      {
        id: `new-${Date.now()}-${Math.random()}`,
        day_of_week: day,
        start_time: defaultStart,
        end_time: defaultEnd,
      },
    ]);
    setDirty(true);
    setError(null);
  }

  function updateShift(
    id: string,
    field: "start_time" | "end_time",
    value: string,
  ) {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)),
    );
    setDirty(true);
    setError(null);
  }

  function removeShift(id: string) {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
    setDirty(true);
    setError(null);
  }

  function copyMondayToWeekdays() {
    const mondayBlocks = blocks.filter((b) => b.day_of_week === 0);
    setBlocks((prev) => {
      const kept = prev.filter(
        (b) => b.day_of_week === 0 || b.day_of_week >= 5,
      );
      const copied: EditableBlock[] = [];
      for (const d of [1, 2, 3, 4]) {
        for (const mb of mondayBlocks) {
          copied.push({
            id: `copy-${d}-${Date.now()}-${Math.random()}`,
            day_of_week: d,
            start_time: mb.start_time,
            end_time: mb.end_time,
          });
        }
      }
      return [...kept, ...copied];
    });
    setDirty(true);
    setError(null);
  }

  function saveSchedule() {
    const err = validateBlocks(blocks);
    if (err) {
      setError(err);
      return;
    }

    const payloadBlocks: AvailabilityBlock[] = blocks.map((b) => ({
      day_of_week: b.day_of_week,
      start_time:
        b.start_time.length === 5 ? `${b.start_time}:00` : b.start_time,
      end_time: b.end_time.length === 5 ? `${b.end_time}:00` : b.end_time,
    }));

    startTransition(async () => {
      const res = await replaceAvailabilityAction(doctorId, {
        blocks: payloadBlocks,
      });
      if (!res.ok) {
        setError(res.error);
        toast.add({
          type: "error",
          title: "Could not save schedule",
          description: res.error,
        });
        return;
      }
      setBlocks(toEditable(res.data));
      setDirty(false);
      setError(null);
      toast.add({
        type: "success",
        title: "Weekly schedule saved",
        description: `${res.data.length} shift block(s) active in ${timezone}.`,
      });
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Weekly Availability Schedule</CardTitle>
        <CardDescription>
          Shifts are interpreted in{" "}
          <span className="font-medium text-foreground">{timezone}</span>.
          Saving replaces the full weekly template for future slot calculation;
          existing booked appointments are untouched.
        </CardDescription>
        <CardAction>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={copyMondayToWeekdays}
            disabled={isPending}
          >
            <Copy data-icon="inline-start" />
            Copy Mon to Tue–Fri
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col divide-y rounded-lg border">
          {WEEKDAYS.map(({ day, label }) => {
            const dayShifts = blocks
              .filter((b) => b.day_of_week === day)
              .sort((a, b) => a.start_time.localeCompare(b.start_time));

            return (
              <div
                key={day}
                className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex min-w-36 items-center gap-2 pt-1">
                  <span className="text-sm font-medium">{label}</span>
                  {dayShifts.length === 0 ? (
                    <Badge variant="outline">Off</Badge>
                  ) : (
                    <Badge variant="secondary">
                      {dayShifts.length} shift{dayShifts.length === 1 ? "" : "s"}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-2">
                  {dayShifts.map((shift) => (
                    <div
                      key={shift.id}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <Input
                        type="time"
                        aria-label={`${label} start time`}
                        value={shift.start_time}
                        onChange={(e) =>
                          updateShift(shift.id, "start_time", e.target.value)
                        }
                        className="w-34"
                      />
                      <span className="text-xs text-muted-foreground">to</span>
                      <Input
                        type="time"
                        aria-label={`${label} end time`}
                        value={shift.end_time}
                        onChange={(e) =>
                          updateShift(shift.id, "end_time", e.target.value)
                        }
                        className="w-34"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${label} shift`}
                        onClick={() => removeShift(shift.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addShift(day)}
                >
                  <Plus data-icon="inline-start" />
                  Add shift
                </Button>
              </div>
            );
          })}
        </div>
      </CardContent>

      <CardFooter className="justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {dirty ? "Unsaved schedule changes" : `${blocks.length} total shifts configured`}
        </span>
        <Button
          type="button"
          disabled={isPending || !dirty}
          onClick={saveSchedule}
        >
          {isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <Check data-icon="inline-start" />
          )}
          {isPending ? "Saving..." : "Save Weekly Schedule"}
        </Button>
      </CardFooter>
    </Card>
  );
}
