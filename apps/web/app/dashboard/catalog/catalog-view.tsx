"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Layers,
  Plus,
  Search,
  Tag,
  X,
} from "lucide-react";

import {
  createConditionAction,
  createSpecialtyAction,
} from "@/app/dashboard/actions";
import type { SpecialtyWithConditions } from "@/lib/types";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field";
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
import { Textarea } from "@workspace/ui/components/textarea";
import { toast } from "@workspace/ui/components/toast";

export function CatalogView({
  specialties,
}: {
  specialties: SpecialtyWithConditions[];
}) {
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();

  // Add Specialty dialog state
  const [specOpen, setSpecOpen] = useState(false);
  const [specName, setSpecName] = useState("");
  const [specDesc, setSpecDesc] = useState("");
  const [specError, setSpecError] = useState<string | null>(null);

  // Add Condition dialog state
  const [condOpen, setCondOpen] = useState(false);
  const [condName, setCondName] = useState("");
  const [condSpecId, setCondSpecId] = useState<string>(
    specialties[0] ? String(specialties[0].id) : "none",
  );
  const [condError, setCondError] = useState<string | null>(null);

  const specialtySelectItems = [
    { label: "Uncategorized (no specialty)", value: "none" },
    ...specialties.map((s) => ({ label: s.name, value: String(s.id) })),
  ];

  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? specialties.filter(
        (s) =>
          s.name.toLowerCase().includes(normalized) ||
          (s.description ?? "").toLowerCase().includes(normalized) ||
          s.conditions.some((c) => c.name.toLowerCase().includes(normalized)),
      )
    : specialties;

  const totalConditions = specialties.reduce(
    (acc, s) => acc + s.conditions.length,
    0,
  );

  function openConditionForSpecialty(specId?: number) {
    setCondError(null);
    setCondName("");
    setCondSpecId(
      specId
        ? String(specId)
        : specialties[0]
          ? String(specialties[0].id)
          : "none",
    );
    setCondOpen(true);
  }

  function handleCreateSpecialty(e: React.FormEvent) {
    e.preventDefault();
    setSpecError(null);

    startTransition(async () => {
      const res = await createSpecialtyAction({
        name: specName.trim(),
        description: specDesc.trim() || null,
      });
      if (!res.ok) {
        setSpecError(res.error);
        toast.add({
          type: "error",
          title: "Could not create specialty",
          description: res.error,
        });
        return;
      }

      toast.add({
        type: "success",
        title: "Specialty added",
        description: res.data.name,
      });
      setSpecOpen(false);
      setSpecName("");
      setSpecDesc("");
    });
  }

  function handleCreateCondition(e: React.FormEvent) {
    e.preventDefault();
    setCondError(null);

    startTransition(async () => {
      const res = await createConditionAction({
        name: condName.trim(),
        specialty_id: condSpecId === "none" ? null : Number(condSpecId),
      });
      if (!res.ok) {
        setCondError(res.error);
        toast.add({
          type: "error",
          title: "Could not create condition",
          description: res.error,
        });
        return;
      }

      toast.add({
        type: "success",
        title: "Condition added",
        description: res.data.name,
      });
      setCondOpen(false);
      setCondName("");
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-3">
          <div className="w-full sm:max-w-xs">
            <InputGroup>
              <InputGroupAddon align="inline-start">
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter specialties or conditions..."
                aria-label="Filter catalog"
              />
              {query && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    aria-label="Clear filter"
                    onClick={() => setQuery("")}
                  >
                    <X />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          </div>
          <Badge variant="secondary" className="hidden sm:inline-flex">
            {specialties.length} specialties · {totalConditions} conditions
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => openConditionForSpecialty()}
          >
            <Tag data-icon="inline-start" />
            Add Condition
          </Button>
          <Button
            onClick={() => {
              setSpecError(null);
              setSpecOpen(true);
            }}
          >
            <Plus data-icon="inline-start" />
            Add Specialty
          </Button>
        </div>
      </div>

      {/* Specialty Cards */}
      {filtered.length === 0 ? (
        <Empty className="border bg-card py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Layers />
            </EmptyMedia>
            <EmptyTitle>No specialties found</EmptyTitle>
            <EmptyDescription>
              {query
                ? "Try clearing your filter or add a new specialty."
                : "Create your first medical specialty to organize doctors and conditions."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setSpecOpen(true)}>
              <Plus data-icon="inline-start" />
              Add Specialty
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((spec) => (
            <Card key={spec.id}>
              <CardHeader>
                <CardTitle>{spec.name}</CardTitle>
                <CardDescription>
                  {spec.description ?? "No description provided."}
                </CardDescription>
                <CardAction>
                  <Badge variant="secondary" className="tabular-nums">
                    {spec.conditions.length}
                  </Badge>
                </CardAction>
              </CardHeader>

              <CardContent className="flex-1">
                {spec.conditions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No conditions linked yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {spec.conditions.map((cond) => (
                      <Badge key={cond.id} variant="outline">
                        {cond.name}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>

              <CardFooter className="justify-between">
                <span className="text-xs text-muted-foreground">
                  ID #{spec.id}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => openConditionForSpecialty(spec.id)}
                >
                  <Plus data-icon="inline-start" />
                  Add condition
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Add Specialty Dialog */}
      <Dialog open={specOpen} onOpenChange={setSpecOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Medical Specialty</DialogTitle>
            <DialogDescription>
              Specialties group doctors and help the WhatsApp booking agent
              route patients.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSpecialty} className="flex flex-col gap-4">
            {specError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{specError}</AlertDescription>
              </Alert>
            )}

            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="spec-name">Specialty Name</FieldLabel>
                <Input
                  id="spec-name"
                  value={specName}
                  onChange={(e) => setSpecName(e.target.value)}
                  placeholder="e.g. Orthopedics, Pediatrics"
                  minLength={2}
                  maxLength={100}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="spec-desc">
                  Description (optional)
                </FieldLabel>
                <Textarea
                  id="spec-desc"
                  value={specDesc}
                  onChange={(e) => setSpecDesc(e.target.value)}
                  rows={3}
                  placeholder="Brief summary of areas covered..."
                />
              </Field>
            </FieldGroup>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setSpecOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Spinner data-icon="inline-start" />}
                Create Specialty
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Condition Dialog */}
      <Dialog open={condOpen} onOpenChange={setCondOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Condition</DialogTitle>
            <DialogDescription>
              Conditions let admins tag what diseases or symptoms each doctor
              treats.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateCondition} className="flex flex-col gap-4">
            {condError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{condError}</AlertDescription>
              </Alert>
            )}

            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="cond-name">Condition Name</FieldLabel>
                <Input
                  id="cond-name"
                  value={condName}
                  onChange={(e) => setCondName(e.target.value)}
                  placeholder="e.g. Migraine, Eczema, Asthma"
                  minLength={2}
                  maxLength={150}
                  required
                />
              </Field>
              <Field>
                <FieldLabel>Specialty</FieldLabel>
                <Select
                  items={specialtySelectItems}
                  value={condSpecId}
                  onValueChange={(val) => {
                    if (val) setCondSpecId(val);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {specialtySelectItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FieldDescription>
                  Linking to a specialty displays this condition inside that
                  specialty&apos;s card and groups it on doctor forms.
                </FieldDescription>
              </Field>
            </FieldGroup>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setCondOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Spinner data-icon="inline-start" />}
                Create Condition
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
