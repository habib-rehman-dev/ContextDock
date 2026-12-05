"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownUp,
  RotateCcw,
  Search,
  X,
} from "lucide-react";

import {
  addDaysToDateString,
  getClinicTodayDateString,
} from "@/lib/format";
import type { AppointmentStatus, DoctorOut } from "@/lib/types";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@workspace/ui/components/input-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Spinner } from "@workspace/ui/components/spinner";

const STATUS_ITEMS: { label: string; value: string }[] = [
  { label: "All statuses", value: "all" },
  { label: "Booked", value: "booked" },
  { label: "Completed", value: "completed" },
  { label: "Cancelled", value: "cancelled" },
  { label: "No-show", value: "no_show" },
];

export function AppointmentsFilters({
  doctors,
  current,
}: {
  doctors: DoctorOut[];
  current: {
    search?: string;
    status?: AppointmentStatus;
    doctor_id?: string;
    patient_id?: string;
    date_from?: string;
    date_to?: string;
    ascending: boolean;
  };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [searchInput, setSearchInput] = useState(current.search ?? "");

  const today = getClinicTodayDateString();
  const next7 = addDaysToDateString(today, 6);
  const last30 = addDaysToDateString(today, -29);

  const doctorItems = [
    { label: "All doctors", value: "all" },
    ...doctors.map((d) => ({ label: d.full_name, value: String(d.id) })),
  ];

  function pushParams(updates: Record<string, string | undefined>) {
    const next = new URLSearchParams(searchParams.toString());
    next.set("page", "1");
    for (const [k, v] of Object.entries(updates)) {
      if (v === undefined || v === "" || v === "all") {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    }
    const qs = next.toString();
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  function resetAll() {
    setSearchInput("");
    startTransition(() => {
      router.push(pathname);
    });
  }

  const hasFilters = Boolean(
    current.search ||
      current.status ||
      current.doctor_id ||
      current.patient_id ||
      current.date_from ||
      current.date_to ||
      current.ascending,
  );

  const isTodayPreset =
    current.date_from === today && current.date_to === today;
  const isNext7Preset =
    current.date_from === today && current.date_to === next7;
  const isLast30Preset =
    current.date_from === last30 && current.date_to === today;

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      {/* Quick date presets + patient filter badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant={!current.date_from && !current.date_to ? "default" : "outline"}
            onClick={() => pushParams({ date_from: undefined, date_to: undefined })}
          >
            All dates
          </Button>
          <Button
            size="sm"
            variant={isTodayPreset ? "default" : "outline"}
            onClick={() =>
              pushParams({ date_from: today, date_to: today, ascending: "true" })
            }
          >
            Today
          </Button>
          <Button
            size="sm"
            variant={isNext7Preset ? "default" : "outline"}
            onClick={() =>
              pushParams({ date_from: today, date_to: next7, ascending: "true" })
            }
          >
            Next 7 days
          </Button>
          <Button
            size="sm"
            variant={isLast30Preset ? "default" : "outline"}
            onClick={() =>
              pushParams({ date_from: last30, date_to: today, ascending: undefined })
            }
          >
            Last 30 days
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {isPending && <Spinner />}
          {current.patient_id && (
            <Badge variant="secondary" className="gap-1">
              Patient #{current.patient_id}
              <button
                type="button"
                aria-label="Clear patient filter"
                onClick={() => pushParams({ patient_id: undefined })}
                className="ml-0.5 rounded-full hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
          {hasFilters && (
            <Button size="sm" variant="ghost" onClick={resetAll}>
              <RotateCcw data-icon="inline-start" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Detailed filter controls */}
      <div className="grid gap-3 md:grid-cols-12">
        <form
          className="md:col-span-4"
          onSubmit={(e) => {
            e.preventDefault();
            pushParams({ search: searchInput.trim() || undefined });
          }}
        >
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search patient name or phone..."
              aria-label="Search patient name or phone"
            />
            {searchInput && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchInput("");
                    pushParams({ search: undefined });
                  }}
                >
                  <X />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
        </form>

        <div className="md:col-span-2">
          <Select
            items={STATUS_ITEMS}
            value={current.status ?? "all"}
            onValueChange={(val) =>
              pushParams({ status: val === "all" ? undefined : val ?? undefined })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {STATUS_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-2">
          <Select
            items={doctorItems}
            value={current.doctor_id ?? "all"}
            onValueChange={(val) =>
              pushParams({
                doctor_id: val === "all" ? undefined : val ?? undefined,
              })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {doctorItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2 md:col-span-3">
          <Input
            type="date"
            aria-label="Date from"
            value={current.date_from ?? ""}
            onChange={(e) =>
              pushParams({ date_from: e.target.value || undefined })
            }
          />
          <Input
            type="date"
            aria-label="Date to"
            value={current.date_to ?? ""}
            onChange={(e) =>
              pushParams({ date_to: e.target.value || undefined })
            }
          />
        </div>

        <div className="md:col-span-1">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            title={
              current.ascending
                ? "Sorted earliest first"
                : "Sorted newest first"
            }
            onClick={() =>
              pushParams({
                ascending: current.ascending ? undefined : "true",
              })
            }
          >
            <ArrowDownUp data-icon="inline-start" />
            <span className="md:hidden">
              {current.ascending ? "Earliest" : "Newest"}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
