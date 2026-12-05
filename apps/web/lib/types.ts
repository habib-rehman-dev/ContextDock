export type AdminUser = {
  id: number;
  email: string;
  full_name: string;
  role: "admin" | "doctor";
  doctor_id: number | null;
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
  busiest_doctors: { doctor_id: number; doctor_name: string; appointments: number }[];
  daily_counts: { date: string; count: number }[];
};