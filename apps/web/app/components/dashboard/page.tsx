import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { apiFetch } from "@/lib/api";
import type { StatsOverview } from "@/lib/types";

const CURRENCY = "PKR"; // change if your clinic uses another currency
const money = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: CURRENCY,
  maximumFractionDigits: 0,
});

export default async function OverviewPage() {
  // Server component: runs on the server, calls FastAPI with the admin's token
  const stats = await apiFetch<StatsOverview>("/admin/stats/overview");

  const cards = [
    { label: "Today", value: stats.today_total, hint: `${stats.today_booked} still marked booked` },
    { label: "Next 7 days", value: stats.upcoming_7_days, hint: "booked appointments" },
    { label: "Completed (30 days)", value: stats.completed_last_30_days, hint: money.format(stats.completed_fees_last_30_days) + " in fees" },
    { label: "Cancelled (30 days)", value: stats.cancelled_last_30_days, hint: `${stats.no_show_last_30_days} no-shows` },
    { label: "Patients", value: stats.total_patients, hint: `${stats.new_patients_last_30_days} new in 30 days` },
    { label: "Active doctors", value: stats.active_doctors, hint: "visible to the WhatsApp agent" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Overview</h1>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader>
              <CardDescription>{c.label}</CardDescription>
              <CardTitle className="text-3xl">{c.value}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-neutral-500">{c.hint}</CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}