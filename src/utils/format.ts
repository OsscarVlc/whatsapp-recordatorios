import { DateTime } from "luxon";

// Fecha y hora legibles en espanol de Mexico, ej. "vie 5 dic 2026, 10:00"
export function formatDateTime(date: Date, zone: string): string {
  return DateTime.fromJSDate(date, { zone }).setLocale("es-MX").toFormat("ccc d LLL yyyy, HH:mm");
}

// Solo la fecha, ej. "5 de diciembre"
export function formatDateLong(date: Date, zone: string): string {
  return DateTime.fromJSDate(date, { zone }).setLocale("es-MX").toFormat("d 'de' LLLL");
}

// Monto con simbolo y separadores de miles, ej. "$1,299.00 MXN"
export function formatAmount(amount: number, currency = "MXN"): string {
  const value = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  return `$${value} ${currency}`;
}
