"use server";

import { revalidatePath } from "next/cache";

import { ApiError, apiFetch } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import type {
  ActionResult,
  AppointmentAdminOut,
  AppointmentStatusUpdate,
  AvailabilityOut,
  AvailabilityReplace,
  ConditionCreate,
  ConditionOut,
  DoctorCreate,
  DoctorOut,
  DoctorUpdate,
  SpecialtyCreate,
  SpecialtyOut,
  TimeOffCreate,
  TimeOffCreatedOut,
} from "@/lib/types";

function toErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}

// ---------------- Appointments ----------------

export async function updateAppointmentStatusAction(
  appointmentId: number,
  payload: AppointmentStatusUpdate,
): Promise<ActionResult<AppointmentAdminOut>> {
  await requireAdmin();
  try {
    const data = await apiFetch<AppointmentAdminOut>(
      `/admin/appointments/${appointmentId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/appointments");
    revalidatePath(`/dashboard/doctors/${data.doctor.id}`);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

// ---------------- Doctors ----------------

export async function createDoctorAction(
  payload: DoctorCreate,
): Promise<ActionResult<DoctorOut>> {
  await requireAdmin();
  try {
    const data = await apiFetch<DoctorOut>("/admin/doctors", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/doctors");
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function updateDoctorAction(
  doctorId: number,
  payload: DoctorUpdate,
): Promise<ActionResult<DoctorOut>> {
  await requireAdmin();
  try {
    const data = await apiFetch<DoctorOut>(`/admin/doctors/${doctorId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/doctors");
    revalidatePath(`/dashboard/doctors/${doctorId}`);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

// ---------------- Weekly Availability ----------------

export async function replaceAvailabilityAction(
  doctorId: number,
  payload: AvailabilityReplace,
): Promise<ActionResult<AvailabilityOut[]>> {
  await requireAdmin();
  try {
    const data = await apiFetch<AvailabilityOut[]>(
      `/admin/doctors/${doctorId}/availability`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
    revalidatePath(`/dashboard/doctors/${doctorId}`);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

// ---------------- Time Off ----------------

export async function addTimeOffAction(
  doctorId: number,
  payload: TimeOffCreate,
): Promise<ActionResult<TimeOffCreatedOut>> {
  await requireAdmin();
  try {
    const data = await apiFetch<TimeOffCreatedOut>(
      `/admin/doctors/${doctorId}/time-off`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    revalidatePath(`/dashboard/doctors/${doctorId}`);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function deleteTimeOffAction(
  doctorId: number,
  timeOffId: number,
): Promise<ActionResult<null>> {
  await requireAdmin();
  try {
    await apiFetch<void>(`/admin/doctors/${doctorId}/time-off/${timeOffId}`, {
      method: "DELETE",
    });
    revalidatePath(`/dashboard/doctors/${doctorId}`);
    return { ok: true, data: null };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

// ---------------- Catalog (Specialties & Conditions) ----------------

export async function createSpecialtyAction(
  payload: SpecialtyCreate,
): Promise<ActionResult<SpecialtyOut>> {
  await requireAdmin();
  try {
    const data = await apiFetch<SpecialtyOut>("/admin/specialties", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    revalidatePath("/dashboard/catalog");
    revalidatePath("/dashboard/doctors");
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function createConditionAction(
  payload: ConditionCreate,
): Promise<ActionResult<ConditionOut>> {
  await requireAdmin();
  try {
    const data = await apiFetch<ConditionOut>("/admin/conditions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    revalidatePath("/dashboard/catalog");
    revalidatePath("/dashboard/doctors");
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
