"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

import { Badge } from "@workspace/ui/components/badge";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@workspace/ui/components/input-group";
import { Spinner } from "@workspace/ui/components/spinner";

export function PatientsSearch({
  currentSearch,
  total,
}: {
  currentSearch?: string;
  total: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [value, setValue] = useState(currentSearch ?? "");

  function applySearch(term: string) {
    const next = new URLSearchParams(searchParams.toString());
    next.set("page", "1");
    if (term.trim()) {
      next.set("search", term.trim());
    } else {
      next.delete("search");
    }
    const qs = next.toString();
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
      <form
        className="w-full sm:max-w-sm"
        onSubmit={(e) => {
          e.preventDefault();
          applySearch(value);
        }}
      >
        <InputGroup>
          <InputGroupAddon align="inline-start">
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Search by name, phone, or email..."
            aria-label="Search patients"
          />
          {value && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                aria-label="Clear search"
                onClick={() => {
                  setValue("");
                  applySearch("");
                }}
              >
                <X />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      </form>

      <div className="flex items-center gap-2">
        {isPending && <Spinner />}
        <Badge variant="secondary" className="tabular-nums">
          {total} patient{total === 1 ? "" : "s"}
        </Badge>
      </div>
    </div>
  );
}
