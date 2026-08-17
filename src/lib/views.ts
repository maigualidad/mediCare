import {
  addDays,
  formatDayMonth,
  formatLongDate,
  minutesSinceScheduled,
  nowTime,
  relativeDayLabel,
} from "./dates";
import {
  caregiverFirstName,
  medicationTitle,
  patientFirstName,
  stockLabel,
} from "./display";
import { SLOT_LABEL, SLOT_NATURAL, SLOT_ORDER, SLOT_TIME } from "./slots";
import {
  isScheduledOn,
  joinDoses,
  LOW_STOCK_DAYS,
  MAX_SNOOZES,
  sortDoses,
  type AppState,
} from "./service";
import type {
  Dose,
  DoseWithMedication,
  Medication,
  Profile,
  Slot,
} from "./types";

/**
 * Modelos de lectura.
 *
 * Funciones puras sobre `AppState`: toda la aritmética de adherencia, stock y
 * alertas vive acá, y las páginas sólo pintan.
 */

const COMPLETED: Dose["status"][] = ["taken", "late"];

function isCompleted(dose: Dose): boolean {
  return COMPLETED.includes(dose.status);
}

// --- Hoy --------------------------------------------------------------------

export interface TodayView {
  dateLabel: string;
  doses: DoseWithMedication[];
  takenCount: number;
  totalCount: number;
  bandTitle: string;
  bandText: string;
}

export function buildTodayView(state: AppState, now = new Date()): TodayView {
  const doses = sortDoses(
    joinDoses(
      state.doses.filter((dose) => dose.date === state.today),
      state.medications,
    ),
  );

  const name = patientFirstName(state.profile);
  const currentTime = nowTime(now);
  const takenCount = doses.filter(isCompleted).length;
  const missed = doses.filter((dose) => dose.status === "missed");

  // Pendientes cuya hora ya pasó: todavía no son omisiones, pero tampoco son
  // "todo en orden". Que la banda las ignore es exactamente el silencio que
  // el producto no quiere.
  const overdue = doses.filter(
    (dose) => dose.status === "pending" && dose.scheduledTime < currentTime,
  );
  const upcoming = doses.filter(
    (dose) => dose.status === "pending" && dose.scheduledTime >= currentTime,
  );

  return {
    dateLabel: formatLongDate(state.today),
    doses,
    takenCount,
    totalCount: doses.length,
    bandTitle: buildBandTitle(name, doses, takenCount, missed, overdue),
    bandText: buildBandText(name, doses, takenCount, missed, overdue, upcoming),
  };
}

function buildBandTitle(
  name: string,
  doses: DoseWithMedication[],
  takenCount: number,
  missed: DoseWithMedication[],
  overdue: DoseWithMedication[],
): string {
  if (missed.length > 0) {
    return missed.length === 1
      ? "Una dosis quedó sin confirmar"
      : `${missed.length} dosis quedaron sin confirmar`;
  }
  if (overdue.length > 0) {
    return overdue.length === 1
      ? "Hay una toma esperando confirmación"
      : `Hay ${overdue.length} tomas esperando confirmación`;
  }
  if (doses.length > 0 && takenCount === doses.length) {
    return `${name} completó todas las tomas de hoy`;
  }
  return "Todo bajo control por ahora";
}

function buildBandText(
  name: string,
  doses: DoseWithMedication[],
  takenCount: number,
  missed: DoseWithMedication[],
  overdue: DoseWithMedication[],
  upcoming: DoseWithMedication[],
): string {
  if (missed.length > 0) {
    const first = missed[0];
    return `${medicationTitle(first.medication)} de las ${first.scheduledTime} no se confirmó. Podés corregir el estado desde la lista de abajo.`;
  }

  if (overdue.length > 0) {
    const first = overdue[0];
    return `${medicationTitle(first.medication)} estaba para las ${first.scheduledTime} y ${name} todavía no la confirmó.`;
  }

  const done =
    takenCount === 0
      ? `${name} todavía no confirmó ninguna toma.`
      : `${name} confirmó ${takenCount === 1 ? "1 toma" : `${takenCount} tomas`} de ${doses.length}.`;

  const next = upcoming[0];
  return (
    done +
    (next
      ? ` La próxima es a las ${next.scheduledTime}, ${next.medication.instructions.toLowerCase()}.`
      : " No le queda ninguna toma para hoy.")
  );
}

// --- Stock ------------------------------------------------------------------

export interface StockItem {
  medication: Medication;
  title: string;
  leftLabel: string;
  daysLeft: number;
  low: boolean;
  barPercent: number;
}

/** Consumo diario promedio, según franjas y frecuencia. */
export function dosesPerDay(med: Medication): number {
  const perDay = med.slots.length;
  switch (med.frequency) {
    case "daily":
      return perDay;
    case "specific_days": {
      const days = med.frequencyConfig
        .split(",")
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n));
      return days.length ? (perDay * days.length) / 7 : 0;
    }
    case "interval":
      return perDay / Math.max(1, Number(med.frequencyConfig) || 1);
    case "prn":
      return 0;
  }
}

export function buildStockView(state: AppState): StockItem[] {
  return state.medications
    .filter((med) => med.active)
    .map((med) => {
      const perDay = dosesPerDay(med);
      const daysLeft = perDay > 0 ? Math.floor(med.stockQty / perDay) : Infinity;
      return {
        medication: med,
        title: medicationTitle(med),
        leftLabel: stockLabel(med),
        daysLeft,
        low: daysLeft <= LOW_STOCK_DAYS,
        barPercent: Math.max(
          4,
          Math.min(
            100,
            Math.round((med.stockQty / Math.max(1, med.stockCapacity)) * 100),
          ),
        ),
      };
    });
}

// --- Historial --------------------------------------------------------------

export interface TreatmentRow {
  medication: Medication;
  title: string;
  schedule: string;
  stockLabel: string;
  lowStock: boolean;
  adherenceLabel: string;
  /** Falso cuando todavía no hay dosis resueltas: no es un 100%, es un vacío. */
  hasAdherence: boolean;
  paused: boolean;
}

export interface WeekDay {
  date: string;
  weekday: string;
  dayNumber: string;
  percent: number;
  completed: number;
  scheduled: number;
  isToday: boolean;
  /** Índigo día completo · ámbar con omisión · lila en curso (RF-6.3). */
  color: string;
}

export interface LogRow {
  dose: DoseWithMedication;
  when: string;
  note: string;
}

export interface HistoryView {
  treatments: TreatmentRow[];
  week: WeekDay[];
  log: LogRow[];
  missedThisWeek: number;
  rangeLabel: string;
}

/** RF-5.4 — porcentaje sobre dosis resueltas; las pendientes no cuentan. */
export function adherenceOf(doses: Dose[]): number | null {
  const resolved = doses.filter((dose) => dose.status !== "pending");
  if (resolved.length === 0) return null;
  return Math.round((resolved.filter(isCompleted).length / resolved.length) * 100);
}

export function buildHistoryView(
  state: AppState,
  windowDays = 30,
  now = new Date(),
): HistoryView {
  const from = addDays(state.today, -(windowDays - 1));
  const inWindow = state.doses.filter((dose) => dose.date >= from);

  // Los pausados también se listan: si desaparecieran no habría desde dónde
  // reanudarlos, y el cuidador necesita ver que siguen existiendo.
  const treatments: TreatmentRow[] = state.medications
    .map((med) => {
      const adherence = adherenceOf(
        inWindow.filter((dose) => dose.medicationId === med.id),
      );
      return {
        medication: med,
        title: medicationTitle(med),
        schedule: scheduleOf(med),
        stockLabel: `${med.stockQty} u.`,
        // RF-7.3 — menos de 5 unidades se marca en rojo en este listado.
        lowStock: med.stockQty < 5,
        adherenceLabel:
          adherence === null ? "Sin datos" : `${adherence}% adherencia`,
        hasAdherence: adherence !== null,
        paused: !med.active,
      };
    });

  const week: WeekDay[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const date = addDays(state.today, offset);
    const dayDoses = state.doses.filter((dose) => dose.date === date);
    const completed = dayDoses.filter(isCompleted).length;
    const scheduled = dayDoses.length;
    const percent = scheduled === 0 ? 0 : Math.round((completed / scheduled) * 100);
    const isToday = offset === 0;
    week.push({
      date,
      weekday: isToday ? "Hoy" : weekdayShort(date),
      dayNumber: dayOfMonth(date),
      percent,
      completed,
      scheduled,
      isToday,
      color: isToday ? "#C9C7FA" : percent < 100 ? "#F2B84B" : "#4C46E8",
    });
  }

  const log: LogRow[] = sortDoses(joinDoses(inWindow, state.medications))
    .reverse()
    .slice(0, 12)
    .map((dose) => ({
      dose,
      when: `${relativeDayLabel(dose.date, state.today)} · ${dose.scheduledTime}`,
      note: noteFor(dose, state.profile),
    }));

  const missedThisWeek = week.reduce(
    (total, day) => total + (day.scheduled - day.completed - pendingOn(state, day.date)),
    0,
  );

  return {
    treatments,
    week,
    log,
    missedThisWeek,
    rangeLabel: buildRangeLabel(week[0].date, state.today),
  };
}

/** "Del 10 al 16 de agosto", o con los dos meses si el rango los cruza. */
function buildRangeLabel(fromISO: string, toISO: string): string {
  const sameMonth = fromISO.slice(0, 7) === toISO.slice(0, 7);
  const from = sameMonth ? dayOfMonth(fromISO) : formatDayMonth(fromISO);
  return `Del ${from} al ${formatDayMonth(toISO)}`;
}

function pendingOn(state: AppState, date: string): number {
  return state.doses.filter((dose) => dose.date === date && dose.status === "pending")
    .length;
}

function noteFor(dose: DoseWithMedication, profile: Profile): string {
  if (dose.status === "missed") return "Sin confirmación";
  if (dose.confirmedBy === "caregiver") {
    return `Corrección de ${caregiverFirstName(profile)}`;
  }
  if (dose.status === "late" && dose.confirmedAt) {
    return `Confirmada ${timeOfIso(dose.confirmedAt)}`;
  }
  if (dose.status === "pending") return "Todavía sin confirmar";
  return `Confirmó ${patientFirstName(profile)}`;
}

function timeOfIso(iso: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

function scheduleOf(med: Medication): string {
  const slots = med.slots.map((slot) => `${SLOT_LABEL[slot]} · ${SLOT_TIME[slot]}`);
  return slots.join(" · ");
}

function weekdayShort(dateISO: string): string {
  const text = new Intl.DateTimeFormat("es-AR", {
    timeZone: "UTC",
    weekday: "short",
  }).format(new Date(`${dateISO}T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1).replace(".", "");
}

function dayOfMonth(dateISO: string): string {
  return String(new Date(`${dateISO}T00:00:00Z`).getUTCDate());
}

// --- Recordatorios ----------------------------------------------------------

export interface SimulatorDose {
  id: string;
  title: string;
  time: string;
  stage: number;
}

/** Tomas de hoy sobre las que todavía tiene sentido escalar. */
export function buildSimulatorDoses(state: AppState): SimulatorDose[] {
  return sortDoses(
    joinDoses(
      state.doses.filter(
        (dose) =>
          dose.date === state.today &&
          (dose.status === "pending" || dose.status === "missed"),
      ),
      state.medications,
    ),
  ).map((dose) => ({
    id: dose.id,
    title: medicationTitle(dose.medication),
    time: dose.scheduledTime,
    stage: dose.escalationStage,
  }));
}

export interface NotificationRow {
  id: string;
  when: string;
  channel: string;
  body: string;
}

const CHANNEL_LABEL: Record<string, string> = {
  push: "Push a la paciente",
  sms: "SMS a la paciente",
  caregiver: "Aviso al cuidador",
};

/** Los últimos avisos registrados, más nuevos primero. */
export function buildNotificationFeed(
  state: AppState,
  limit = 6,
): NotificationRow[] {
  return [...state.notifications]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, limit)
    .map((notification) => ({
      id: notification.id,
      when: timeOfIso(notification.createdAt),
      channel: CHANNEL_LABEL[notification.channel] ?? notification.channel,
      body: notification.body,
    }));
}

// --- Alertas ----------------------------------------------------------------

export interface Alert {
  id: string;
  tone: "red" | "neutral";
  title: string;
  when: string;
  detail: string;
  /** Dosis sobre la que se puede actuar directamente desde el drawer. */
  doseId: string | null;
}

/** RF-6.2 — el centro de alertas se arma con datos reales, no con una lista fija. */
export function buildAlerts(state: AppState): Alert[] {
  const alerts: Alert[] = [];
  const from = addDays(state.today, -6);

  const missed = sortDoses(
    joinDoses(
      state.doses.filter((dose) => dose.status === "missed" && dose.date >= from),
      state.medications,
    ),
  ).reverse();

  for (const dose of missed) {
    alerts.push({
      id: `missed-${dose.id}`,
      tone: "red",
      title: "Dosis omitida",
      when: `${relativeDayLabel(dose.date, state.today)} ${dose.scheduledTime}`,
      detail: `${medicationTitle(dose.medication)}. ${patientFirstName(state.profile)} no confirmó después de 60 minutos.`,
      doseId: dose.id,
    });
  }

  for (const item of buildStockView(state)) {
    if (!item.low) continue;
    alerts.push({
      id: `stock-${item.medication.id}`,
      tone: "red",
      title: "Stock bajo",
      when: "Hoy",
      detail: `${item.title}: ${
        item.daysLeft === 0
          ? "no queda stock"
          : `quedan ${item.daysLeft} ${item.daysLeft === 1 ? "día" : "días"} de tratamiento`
      }.`,
      doseId: null,
    });
  }

  const corrections = sortDoses(
    joinDoses(
      state.doses.filter(
        (dose) => dose.confirmedBy === "caregiver" && dose.date >= from,
      ),
      state.medications,
    ),
  ).reverse();

  for (const dose of corrections.slice(0, 3)) {
    alerts.push({
      id: `fix-${dose.id}`,
      tone: "neutral",
      title: "Corrección manual",
      when: `${relativeDayLabel(dose.date, state.today)} ${dose.scheduledTime}`,
      detail: `Marcaste como tomada la dosis de ${medicationTitle(dose.medication)}.`,
      doseId: null,
    });
  }

  return alerts;
}

export function countUnresolved(alerts: Alert[]): number {
  return alerts.filter((alert) => alert.tone === "red").length;
}

// --- Pantalla del paciente --------------------------------------------------

export interface PatientView {
  greeting: string;
  patientName: string;
  dateLabel: string;
  timeLabel: string;
  takenCount: number;
  totalCount: number;
  /** Dosis de la misma franja que se confirman juntas (RF-3.8). */
  dueGroup: DoseWithMedication[];
  dueSlot: Slot | null;
  canSnooze: boolean;
  upcoming: DoseWithMedication[];
  restText: string;
  caregiverName: string;
  caregiverPhone: string;
}

export function buildPatientView(state: AppState, now = new Date()): PatientView {
  const today = sortDoses(
    joinDoses(
      state.doses.filter((dose) => dose.date === state.today),
      state.medications,
    ),
  );

  const pending = today.filter((dose) => dose.status === "pending");

  // Una dosis está en pantalla cuando llegó su hora y no está pospuesta
  // (RF-3.4). Cada posposición la saca de pantalla por 15 minutos.
  const due = pending.filter((dose) => {
    if (minutesSinceScheduled(dose.date, dose.scheduledTime, now) < 0) return false;
    if (!dose.snoozedUntil) return true;
    return now.getTime() >= Date.parse(dose.snoozedUntil);
  });

  const dueSlot = due.length > 0 ? due[0].slot : null;
  const dueGroup = dueSlot ? due.filter((dose) => dose.slot === dueSlot) : [];
  const dueIds = new Set(dueGroup.map((dose) => dose.id));

  return {
    greeting: `Hola, ${patientFirstName(state.profile)}`,
    dateLabel: formatLongDate(state.today),
    timeLabel: nowTime(now),
    takenCount: today.filter(isCompleted).length,
    totalCount: today.length,
    dueGroup,
    dueSlot,
    canSnooze: dueGroup.every((dose) => dose.snoozeCount < MAX_SNOOZES),
    upcoming: pending.filter((dose) => !dueIds.has(dose.id)),
    restText: buildRestText(state, pending, dueIds, now),
    patientName: patientFirstName(state.profile),
    caregiverName: caregiverFirstName(state.profile),
    caregiverPhone: state.profile.caregiverPhone,
  };
}

/**
 * RF-3.7 — el estado vacío tiene que confirmar activamente que todo está bien.
 * Una pantalla sin nada genera la duda "¿está funcionando?".
 */
function buildRestText(
  state: AppState,
  pending: DoseWithMedication[],
  dueIds: Set<string>,
  now: Date,
): string {
  const next = pending.find((dose) => !dueIds.has(dose.id));
  if (next) {
    return `No tenés nada para tomar ahora. La próxima es a las ${next.scheduledTime}, ${next.medication.instructions.toLowerCase()}.`;
  }

  const tomorrow = addDays(state.today, 1);
  const firstTomorrow = state.medications
    .filter((med) => isScheduledOn(med, tomorrow))
    .flatMap((med) => med.slots.map((slot) => ({ med, slot })))
    .sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot))[0];

  if (firstTomorrow) {
    return `Ya tomaste todo lo de hoy. La próxima es mañana a las ${SLOT_TIME[firstTomorrow.slot]}.`;
  }
  return "Ya tomaste todo lo de hoy. No tenés nada más pendiente.";
}

/** "tu pastilla de la mañana" — cómo la nombra el mensaje de confirmación. */
export function slotPhrase(slot: Slot | null): string {
  return slot ? SLOT_NATURAL[slot] : "de ahora";
}
