import { DEFAULT_TIMEZONE } from "./platform";

// Las fechas se guardan en UTC y se muestran en la zona horaria del negocio (regla 8).

export function formatDateTime(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatDate(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

/** Fecha de hoy en la zona horaria dada, como "aaaa-mm-dd" (para campos de fecha). */
export function todayInTimeZone(timeZone: string = DEFAULT_TIMEZONE, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts; // en-CA ya formatea como aaaa-mm-dd
}

/** Diferencia en minutos entre la hora local de `timeZone` y UTC en un instante dado. */
function offsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/**
 * Instante UTC en que empieza el día "aaaa-mm-dd" en la zona horaria dada (más `addDays` días).
 * Ej.: "2026-11-30" en Tucumán (UTC−3) → 2026-11-30T03:00:00Z.
 */
export function startOfDayInTimeZone(dateText: string, timeZone: string, addDays = 0): Date {
  const [year, month, day] = dateText.split("-").map(Number) as [number, number, number];
  const utcMidnight = Date.UTC(year, month - 1, day + addDays);
  const offset = offsetMinutes(timeZone, new Date(utcMidnight));
  return new Date(utcMidnight - offset * 60_000);
}
