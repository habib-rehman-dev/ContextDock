"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, Search, X } from "lucide-react";

import { DoctorForm } from "@/components/doctor-form";
import type { SpecialtyWithConditions } from "@/lib/types";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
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

const ACTIVE_ITEMS = [
  { label: "All doctors", value: "all" },
  { label: "Active only", value: "true" },
  { label: "Inactive only", value: "false" },
];

export function DoctorsToolbar({
  specialties,
  currentSearch,
  currentActive,
}: {
  specialties: SpecialtyWithConditions[];
  currentSearch?: string;
  currentActive?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [searchInput, setSearchInput] = useState(currentSearch ?? "");
  const [createOpen, setCreateOpen] = useState(false);

  function pushParams(updates: Record<string, string | undefined>) {
    const next = new URLSearchParams(searchParams.toString());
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

  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
        <form
          className="w-full sm:max-w-xs"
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
              placeholder="Search doctor name..."
              aria-label="Search doctor name"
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

        <Select
          items={ACTIVE_ITEMS}
          value={currentActive ?? "all"}
          onValueChange={(val) =>
            pushParams({ is_active: val === "all" ? undefined : val ?? undefined })
          }
        >
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {ACTIVE_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>

        {isPending && <Spinner />}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogTrigger render={<Button />}>
          <Plus data-icon="inline-start" />
          Add Doctor
        </DialogTrigger>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add New Doctor</DialogTitle>
            <DialogDescription>
              Create a doctor profile. You can configure weekly schedule and
              time off right after creating.
            </DialogDescription>
          </DialogHeader>
          <DoctorForm
            specialties={specialties}
            onCancel={() => setCreateOpen(false)}
            onSuccess={(created) => {
              setCreateOpen(false);
              router.push(`/dashboard/doctors/${created.id}`);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
