import {
  TIME_IN_MS,
  TIME_IN_SECONDS,
  VIETNAM_TIMEZONE,
} from "@/common/constants/time.constant";

const VN_CALENDAR_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: VIETNAM_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatVnCalendarDate(date: Date): string {
  return VN_CALENDAR_FORMATTER.format(date);
}

export function formatVnCompactDate(date: Date): string {
  return VN_CALENDAR_FORMATTER.format(date).replaceAll("-", "");
}

export function secondsToMs(seconds: number): number {
  return seconds * TIME_IN_MS.SECOND;
}

export function minutesToSeconds(minutes: number): number {
  return minutes * TIME_IN_SECONDS.MINUTE;
}

export function minutesToMs(minutes: number): number {
  return minutes * TIME_IN_MS.MINUTE;
}

export function hoursToSeconds(hours: number): number {
  return hours * TIME_IN_SECONDS.HOUR;
}

export function hoursToMs(hours: number): number {
  return hours * TIME_IN_MS.HOUR;
}

export function daysToSeconds(days: number): number {
  return days * TIME_IN_SECONDS.DAY;
}

export function daysToMs(days: number): number {
  return days * TIME_IN_MS.DAY;
}

export function parseDuration(
  duration: string | number,
  defaultMs: number = 7 * TIME_IN_MS.DAY,
): number {
  if (typeof duration === "number") {
    return duration * TIME_IN_MS.SECOND;
  }

  const trimmed = duration.trim();
  const value = parseInt(trimmed, 10);
  const unit = trimmed.slice(-1).toLowerCase();

  if (Number.isNaN(value)) {
    return defaultMs;
  }

  switch (unit) {
    case "s":
      return value * TIME_IN_MS.SECOND;
    case "m":
      return value * TIME_IN_MS.MINUTE;
    case "h":
      return value * TIME_IN_MS.HOUR;
    case "d":
      return value * TIME_IN_MS.DAY;
    case "w":
      return value * TIME_IN_MS.WEEK;
    default:
      return Number.isNaN(Number(trimmed)) ? defaultMs : Number(trimmed);
  }
}

export function getExpiryDate(
  duration: string | number,
  fromDate: Date = new Date(),
): Date {
  return new Date(fromDate.getTime() + parseDuration(duration));
}

export function getPastDate(
  duration: string | number,
  fromDate: Date = new Date(),
): Date {
  return new Date(fromDate.getTime() - parseDuration(duration));
}
