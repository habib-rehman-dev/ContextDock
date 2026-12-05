export type AdminUser = {
  id: number;
  email: string;
  full_name: string;
  role: "admin" | "doctor";
  doctor_id: number | null;
};

export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  page_size: number;
};

export type ConditionOut = {
  id: number;
  name: string;
  specialty_id: number | null;
};

export type SpecialtyOut = {
  id: number;
  name: string;
  description: string | null;
};

export type SpecialtyWithConditions = SpecialtyOut & {
  conditions: ConditionOut[];
};

export type SpecialtyCreate = {
  name: string;
  description?: string | null;
};

export type ConditionCreate = {
  name: string;
  specialty_id?: number | null;
};

export type DoctorOut = {
  id: number;
  full_name: string;
  email: string | null;
  phone: string | null;
  specialty: SpecialtyOut;
  conditions: ConditionOut[];
  bio: string | null;
  experience_years: number | null;
  consultation_fee: number;
  slot_minutes: number;
  timezone: string;
  is_active: boolean;
  created_at: string;
};

export type DoctorCreate = {
  full_name: string;
  email?: string | null;
  phone?: string | null;
  specialty_id: number;
  bio?: string | null;
  experience_years?: number | null;
  consultation_fee: number;
  slot_minutes: number;
  timezone: string;
  condition_ids: number[];
  is_active: boolean;
};

export type DoctorUpdate = Partial<DoctorCreate>;

export type AvailabilityBlock = {
  day_of_week: number; // 0 = Monday ... 6 = Sunday
  start_time: string; // "HH:MM:SS" or "HH:MM"
  end_time: string;
};

export type AvailabilityOut = AvailabilityBlock & {
  id: number;
};

export type AvailabilityReplace = {
  blocks: AvailabilityBlock[];
};

export type TimeOffCreate = {
  start_at: string; // ISO datetime with timezone offset
  end_at: string; // ISO datetime with timezone offset
  reason?: string | null;
};

export type TimeOffOut = {
  id: number;
  doctor_id: number;
  start_at: string;
  end_at: string;
  reason: string | null;
};

export type TimeOffCreatedOut = TimeOffOut & {
  conflicting_booked_appointments: number;
};

export type PatientOut = {
  id: number;
  full_name: string;
  phone: string;
  email: string | null;
  date_of_birth: string | null;
  gender: string | null;
  created_at: string;
  appointments_count: number;
};

export type PatientBrief = {
  id: number;
  full_name: string;
  phone: string;
};

export type DoctorBrief = {
  id: number;
  full_name: string;
};

export type AppointmentStatus = "booked" | "cancelled" | "completed" | "no_show";

export type AppointmentAdminOut = {
  id: number;
  patient: PatientBrief;
  doctor: DoctorBrief;
  start_at: string;
  end_at: string;
  status: AppointmentStatus;
  reason: string | null;
  fee_charged: number;
  cancel_reason: string | null;
  created_at: string;
};

export type AppointmentStatusUpdate = {
  status: "completed" | "no_show" | "cancelled";
  cancel_reason?: string | null;
};

export type DailyCount = {
  date: string;
  count: number;
};

export type DoctorLoad = {
  doctor_id: number;
  doctor_name: string;
  appointments: number;
};

export type StatsOverview = {
  today_total: number;
  today_booked: number;
  upcoming_7_days: number;
  completed_last_30_days: number;
  cancelled_last_30_days: number;
  no_show_last_30_days: number;
  completed_fees_last_30_days: number;
  total_patients: number;
  new_patients_last_30_days: number;
  active_doctors: number;
  busiest_doctors: DoctorLoad[];
  daily_counts: DailyCount[];
};

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };
