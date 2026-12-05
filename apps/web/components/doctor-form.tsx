"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Check, Plus } from "lucide-react";

import {
  createDoctorAction,
  updateDoctorAction,
} from "@/app/dashboard/actions";
import { CLINIC_TIMEZONE, COMMON_TIMEZONES } from "@/lib/format";
import type {
  DoctorCreate,
  DoctorOut,
  SpecialtyWithConditions,
} from "@/lib/types";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Spinner } from "@workspace/ui/components/spinner";
import { Switch } from "@workspace/ui/components/switch";
import { Textarea } from "@workspace/ui/components/textarea";
import { toast } from "@workspace/ui/components/toast";

export function DoctorForm({
  specialties,
  doctor,
  onSuccess,
  onCancel,
}: {
  specialties: SpecialtyWithConditions[];
  doctor?: DoctorOut;
  onSuccess?: (saved: DoctorOut) => void;
  onCancel?: () => void;
}) {
  const isEdit = Boolean(doctor);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState(doctor?.full_name ?? "");
  const [email, setEmail] = useState(doctor?.email ?? "");
  const [phone, setPhone] = useState(doctor?.phone ?? "");
  const [specialtyId, setSpecialtyId] = useState<string>(
    doctor
      ? String(doctor.specialty.id)
      : specialties[0]
        ? String(specialties[0].id)
        : "",
  );
  const [fee, setFee] = useState(
    doctor ? String(doctor.consultation_fee) : "2500",
  );
  const [slotMinutes, setSlotMinutes] = useState(
    doctor ? String(doctor.slot_minutes) : "30",
  );
  const [experienceYears, setExperienceYears] = useState(
    doctor?.experience_years != null ? String(doctor.experience_years) : "",
  );
  const [timezone, setTimezone] = useState(
    doctor?.timezone ?? CLINIC_TIMEZONE,
  );
  const [bio, setBio] = useState(doctor?.bio ?? "");
  const [isActive, setIsActive] = useState(doctor?.is_active ?? true);
  const [selectedConditions, setSelectedConditions] = useState<number[]>(
    doctor?.conditions.map((c) => c.id) ?? [],
  );

  const specialtyItems = specialties.map((s) => ({
    label: s.name,
    value: String(s.id),
  }));

  const tzList = COMMON_TIMEZONES.includes(
    timezone as (typeof COMMON_TIMEZONES)[number],
  )
    ? [...COMMON_TIMEZONES]
    : [timezone, ...COMMON_TIMEZONES];
  const timezoneItems = tzList.map((tz) => ({ label: tz, value: tz }));

  function toggleCondition(id: number, checked: boolean) {
    setSelectedConditions((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id),
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!specialtyId) {
      setError("Please create and select a specialty first.");
      return;
    }

    const parsedFee = Number(fee);
    const parsedSlot = Number(slotMinutes);
    const parsedExp =
      experienceYears.trim() === "" ? null : Number(experienceYears);

    if (Number.isNaN(parsedFee) || parsedFee < 0) {
      setError("Consultation fee must be 0 or greater.");
      return;
    }
    if (Number.isNaN(parsedSlot) || parsedSlot < 5 || parsedSlot > 240) {
      setError("Slot duration must be between 5 and 240 minutes.");
      return;
    }
    if (
      parsedExp !== null &&
      (Number.isNaN(parsedExp) || parsedExp < 0 || parsedExp > 80)
    ) {
      setError("Experience years must be between 0 and 80.");
      return;
    }

    const payload: DoctorCreate = {
      full_name: fullName.trim(),
      email: email.trim() || null,
      phone: phone.trim() || null,
      specialty_id: Number(specialtyId),
      bio: bio.trim() || null,
      experience_years: parsedExp,
      consultation_fee: parsedFee,
      slot_minutes: parsedSlot,
      timezone,
      condition_ids: selectedConditions,
      is_active: isActive,
    };

    startTransition(async () => {
      const res = isEdit && doctor
        ? await updateDoctorAction(doctor.id, payload)
        : await createDoctorAction(payload);

      if (!res.ok) {
        setError(res.error);
        toast.add({
          type: "error",
          title: isEdit ? "Failed to update doctor" : "Failed to create doctor",
          description: res.error,
        });
        return;
      }

      toast.add({
        type: "success",
        title: isEdit ? "Doctor profile saved" : "Doctor created",
        description: res.data.full_name,
      });
      onSuccess?.(res.data);
    });
  }

  const orderedSpecialties = [...specialties].sort((a, b) => {
    if (String(a.id) === specialtyId) return -1;
    if (String(b.id) === specialtyId) return 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="doc-full-name">Full Name</FieldLabel>
            <Input
              id="doc-full-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Dr. Ayesha Khan"
              minLength={2}
              maxLength={150}
              required
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="doc-email">Email</FieldLabel>
            <Input
              id="doc-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ayesha@clinic.test"
              maxLength={255}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="doc-phone">Phone</FieldLabel>
            <Input
              id="doc-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+92 300 1234567"
              maxLength={30}
            />
          </Field>

          <Field>
            <FieldLabel>Specialty</FieldLabel>
            <Select
              items={specialtyItems}
              value={specialtyId}
              onValueChange={(val) => {
                if (val) setSpecialtyId(val);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {specialtyItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel>Timezone</FieldLabel>
            <Select
              items={timezoneItems}
              value={timezone}
              onValueChange={(val) => {
                if (val) setTimezone(val);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {timezoneItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel htmlFor="doc-fee">Consultation Fee (PKR)</FieldLabel>
            <Input
              id="doc-fee"
              type="number"
              min={0}
              step="any"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="doc-slot">Slot (min)</FieldLabel>
              <Input
                id="doc-slot"
                type="number"
                min={5}
                max={240}
                value={slotMinutes}
                onChange={(e) => setSlotMinutes(e.target.value)}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="doc-exp">Experience (yrs)</FieldLabel>
              <Input
                id="doc-exp"
                type="number"
                min={0}
                max={80}
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                placeholder="Optional"
              />
            </Field>
          </div>

          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="doc-bio">Bio</FieldLabel>
            <Textarea
              id="doc-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              placeholder="Short background, qualifications, and languages spoken..."
            />
          </Field>
        </div>

        <Field orientation="horizontal" className="rounded-lg border p-3">
          <FieldContent>
            <FieldLabel htmlFor="doc-active">
              Active for WhatsApp Booking
            </FieldLabel>
            <FieldDescription>
              Inactive doctors are hidden from patient search and new bookings
              without deleting appointment history.
            </FieldDescription>
          </FieldContent>
          <Switch
            id="doc-active"
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        </Field>

        <FieldSet>
          <FieldLegend variant="label">Conditions Treated</FieldLegend>
          <FieldDescription>
            Select the medical conditions this doctor handles ({selectedConditions.length}{" "}
            selected).
          </FieldDescription>

          {specialties.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No specialties or conditions found in the catalog yet.
            </p>
          ) : (
            <div className="flex max-h-60 flex-col gap-3 overflow-y-auto rounded-lg border p-3">
              {orderedSpecialties.map((spec) => {
                if (spec.conditions.length === 0) return null;
                const isPrimary = String(spec.id) === specialtyId;
                return (
                  <div key={spec.id} className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        {spec.name}
                      </span>
                      {isPrimary && <Badge variant="secondary">Primary</Badge>}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {spec.conditions.map((cond) => {
                        const checked = selectedConditions.includes(cond.id);
                        return (
                          <Field
                            key={cond.id}
                            orientation="horizontal"
                            className="gap-2 rounded-md border px-2.5 py-2"
                          >
                            <Checkbox
                              id={`cond-${cond.id}`}
                              checked={checked}
                              onCheckedChange={(val) =>
                                toggleCondition(cond.id, Boolean(val))
                              }
                            />
                            <FieldLabel
                              htmlFor={`cond-${cond.id}`}
                              className="cursor-pointer font-normal"
                            >
                              {cond.name}
                            </FieldLabel>
                          </Field>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </FieldSet>
      </FieldGroup>

      <div className="flex items-center justify-end gap-2 border-t pt-4">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={isPending}>
          {isPending ? (
            <Spinner data-icon="inline-start" />
          ) : isEdit ? (
            <Check data-icon="inline-start" />
          ) : (
            <Plus data-icon="inline-start" />
          )}
          {isPending
            ? "Saving..."
            : isEdit
              ? "Save Changes"
              : "Create Doctor"}
        </Button>
      </div>
    </form>
  );
}
