export const CLINIC_TIMEZONE = "Asia/Karachi";
export const CLINIC_CURRENCY = "PKR";

export const WEEKDAYS = [
  { day: 0, label: "Monday", short: "Mon" },
  { day: 1, label: "Tuesday", short: "Tue" },
  { day: 2, label: "Wednesday", short: "Wed" },
  { day: 3, label: "Thursday", short: "Thu" },
  { day: 4, label: "Friday", short: "Fri" },
  { day: 5, label: "Saturday", short: "Sat" },
  { day: 6, label: "Sunday", short: "Sun" },
] as const;

export const COMMON_TIMEZONES = [
  "Asia/Karachi",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Asia/Kolkata",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
] as const;

const pkrFormatter = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: CLINIC_CURRENCY,
  maximumFractionDigits: 0,
});

export function formatMoney(amount: number): string {
  return pkrFormatter.format(amount);
}

export function formatDateTime(
  iso: string,
  timeZone: string = CLINIC_TIMEZONE,
): string {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function formatDate(
  isoOrDate: string,
  timeZone: string = CLINIC_TIMEZONE,
): string {
  // Pure YYYY-MM-DD strings should not shift across timezones
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
    const [y, m, d] = isoOrDate.split("-").map(Number);
    return new Intl.DateTimeFormat("en-PK", {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y!, m! - 1, d!)));
  }
  return new Intl.DateTimeFormat("en-PK", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(isoOrDate));
}

export function formatTimeRange(
  startIso: string,
  endIso: string,
  timeZone: string = CLINIC_TIMEZONE,
): string {
  const fmt = new Intl.DateTimeFormat("en-PK", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${fmt.format(new Date(startIso))} – ${fmt.format(new Date(endIso))}`;
}

export function formatShortTime(timeStr: string): string {
  const [hStr, mStr] = timeStr.split(":");
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function trimTimeSeconds(timeStr: string): string {
  return timeStr.slice(0, 5);
}

export function getClinicTodayDateString(
  timeZone: string = CLINIC_TIMEZONE,
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Compute an ISO-8601 string with explicit numeric offset (e.g. +05:00) for a
 * `YYYY-MM-DDTHH:mm` local datetime string in the given IANA timezone.
 */
export function localDateTimeToOffsetIso(
  localDateTime: string,
  timeZone: string = CLINIC_TIMEZONE,
): string {
  const [datePart, timePart] = localDateTime.split("T");
  if (!datePart || !timePart) {
    throw new Error("Invalid date/time format");
  }
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm] = timePart.split(":").map(Number);
  const approxUtc = new Date(Date.UTC(y!, m! - 1, d!, hh!, mm!, 0));

  const tzPart = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
  })
    .formatToParts(approxUtc)
    .find((p) => p.type === "timeZoneName")?.value;

  let offset = "+00:00";
  if (tzPart && tzPart !== "GMT" && tzPart !== "UTC") {
    const match = tzPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (match) {
      const sign = match[1]!;
      const hrs = match[2]!.padStart(2, "0");
      const mins = (match[3] ?? "00").padStart(2, "0");
      offset = `${sign}${hrs}:${mins}`;
    }
  }

  return `${datePart}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00${offset}`;
}

export function getInitials(name: string): string {
  const cleaned = name.replace(/^Dr\.\s*/i, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}
