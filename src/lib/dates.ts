/**
 * Utilidades de fecha.
 *
 * Las dosis se calculan en la zona horaria del paciente, no en UTC del
 * servidor (PRD §10, caso borde "cambio de horario de verano"). Las fechas
 * calendario se manejan como strings YYYY-MM-DD y la aritmética sobre ellas
 * es pura, sin zona horaria; sólo `instantFor` cruza al eje de tiempo real.
 */

export const PATIENT_TIMEZONE = "America/Argentina/Buenos_Aires";

type TzParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function partsInTz(date: Date, timeZone: string): TzParts {
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const bag: Record<string, string> = {};
  for (const { type, value } of dtf.formatToParts(date)) bag[type] = value;
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour: Number(bag.hour),
    minute: Number(bag.minute),
    second: Number(bag.second),
  };
}

function asUtcMs(p: TzParts): number {
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/** Desfase de la zona respecto de UTC, en milisegundos, en ese instante. */
function tzOffsetMs(date: Date, timeZone: string): number {
  return asUtcMs(partsInTz(date, timeZone)) - date.getTime();
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Fecha calendario de hoy en la zona del paciente. */
export function todayISO(now: Date = new Date()): string {
  const p = partsInTz(now, PATIENT_TIMEZONE);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Hora actual HH:MM en la zona del paciente. */
export function nowTime(now: Date = new Date()): string {
  const p = partsInTz(now, PATIENT_TIMEZONE);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/**
 * Instante real correspondiente a una fecha/hora local del paciente.
 * Se resuelve en dos pasos porque el desfase depende del instante buscado
 * (relevante en zonas con horario de verano).
 */
export function instantFor(dateISO: string, timeHHMM: string): Date {
  const naive = Date.parse(`${dateISO}T${timeHHMM}:00Z`);
  let guess = new Date(naive - tzOffsetMs(new Date(naive), PATIENT_TIMEZONE));
  guess = new Date(naive - tzOffsetMs(guess, PATIENT_TIMEZONE));
  return guess;
}

/** Minutos transcurridos desde la hora programada de una dosis. */
export function minutesSinceScheduled(
  dateISO: string,
  timeHHMM: string,
  now: Date = new Date(),
): number {
  return (now.getTime() - instantFor(dateISO, timeHHMM).getTime()) / 60000;
}

// --- Aritmética de calendario (pura, sobre YYYY-MM-DD) ----------------------

function toUtcDate(dateISO: string): Date {
  return new Date(`${dateISO}T00:00:00Z`);
}

export function addDays(dateISO: string, days: number): string {
  const d = toUtcDate(dateISO);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export function weekdayOf(dateISO: string): number {
  return toUtcDate(dateISO).getUTCDay();
}

/** Días calendario entre dos fechas (b − a). */
export function daysBetween(aISO: string, bISO: string): number {
  return Math.round(
    (toUtcDate(bISO).getTime() - toUtcDate(aISO).getTime()) / 86400000,
  );
}

// --- Formato en español rioplatense ----------------------------------------

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Sábado 16 de agosto" */
export function formatLongDate(dateISO: string): string {
  const text = new Intl.DateTimeFormat("es-AR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(toUtcDate(dateISO));
  return capitalize(text.replace(",", ""));
}

/** "16 de agosto" */
export function formatDayMonth(dateISO: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
  }).format(toUtcDate(dateISO));
}

/** "Lun", "Mar", … */
export function formatWeekdayShort(dateISO: string): string {
  const text = new Intl.DateTimeFormat("es-AR", {
    timeZone: "UTC",
    weekday: "short",
  }).format(toUtcDate(dateISO));
  return capitalize(text.replace(".", ""));
}

/** Número de día del mes, sin cero a la izquierda. */
export function dayNumber(dateISO: string): string {
  return String(toUtcDate(dateISO).getUTCDate());
}

/**
 * Cómo se nombra una fecha en el registro de dosis: "Hoy", "Ayer",
 * o "Mar 11" para cualquier otra.
 */
export function relativeDayLabel(dateISO: string, todayIso: string): string {
  const diff = daysBetween(dateISO, todayIso);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Ayer";
  return `${formatWeekdayShort(dateISO)} ${dayNumber(dateISO)}`;
}
