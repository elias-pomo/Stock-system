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
