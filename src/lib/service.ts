import "server-only";

import {
  addDays,
  daysBetween,
  instantFor,
  minutesSinceScheduled,
  nowTime,
  todayISO,
  weekdayOf,
} from "./dates";
import { medicationTitle } from "./display";
import { buildSeedMedications, SEED_HISTORY_DAYS } from "./seed";
import { compareSlots, SLOT_ORDER, SLOT_TIME } from "./slots";
import { getStore } from "./store";
import { newId } from "./store/driver";
import type {
  Actor,
  AuditEntry,
  Dose,
  DoseWithMedication,
  Medication,
  Slot,
} from "./types";

/**
 * Capa de negocio.
 *
 * Toda la lectura pasa por `loadState`, que se encarga de tres cosas antes de
 * devolver datos: sembrar la demo la primera vez, materializar las dosis del
 * día y cerrar los días pasados.
 */

/** RF-5.2 — confirmada entre 30 y 60 minutos después cuenta como tarde. */
const LATE_AFTER_MINUTES = 30;
/** RF-4.4 — a los 60 minutos sin confirmar, la dosis se da por omitida. */
const MISSED_AFTER_MINUTES = 60;
/** RF-3.4 — cada posposición corre el recordatorio 15 minutos. */
export const SNOOZE_MINUTES = 15;
export const MAX_SNOOZES = 2;
/** RF-7.3 — umbral de alerta de stock. */
export const LOW_STOCK_DAYS = 5;

export interface AppState {
  today: string;
  medications: Medication[];
  doses: Dose[];
}

// --- Programación -----------------------------------------------------------

/** ¿Este medicamento se toma en esta fecha? (RF-2.4, RF-2.5) */
export function isScheduledOn(med: Medication, dateISO: string): boolean {
  if (!med.active) return false;
  // "Según necesidad" no genera recordatorios (RF-2.8).
  if (med.frequency === "prn") return false;
  if (dateISO < med.startDate) return false;
  if (med.endDate && dateISO > med.endDate) return false;

  switch (med.frequency) {
    case "daily":
      return true;
    case "specific_days": {
      const days = med.frequencyConfig
        .split(",")
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n));
      return days.includes(weekdayOf(dateISO));
    }
    case "interval": {
      const every = Math.max(1, Number(med.frequencyConfig) || 1);
      return daysBetween(med.startDate, dateISO) % every === 0;
    }
  }
}

function makeDose(med: Medication, dateISO: string, slot: Slot): Dose {
  return {
    id: newId("dose"),
    medicationId: med.id,
    date: dateISO,
    slot,
    scheduledTime: SLOT_TIME[slot],
    status: "pending",
    confirmedAt: null,
    confirmedBy: null,
    snoozeCount: 0,
    snoozedUntil: null,
  };
}

/**
 * Genera las dosis que faltan para una fecha.
 *
 * `doses` se materializa por adelantado y no se calcula al vuelo (PRD §8.2):
 * la confirmación necesita un id contra el cual escribir, y el historial tiene
 * que quedar inmune a cambios posteriores del tratamiento.
 *
 * En el producto real esto lo hace un job cada 48 horas. Acá corre al leer,
 * que a un paciente por demo es equivalente y no necesita infraestructura.
 */
function materializeFor(
  dateISO: string,
  medications: Medication[],
  existing: Dose[],
): Dose[] {
  const already = new Set(
    existing
      .filter((dose) => dose.date === dateISO)
      .map((dose) => `${dose.medicationId}:${dose.slot}`),
  );

  const created: Dose[] = [];
  for (const med of medications) {
    if (!isScheduledOn(med, dateISO)) continue;
    for (const slot of med.slots) {
      if (already.has(`${med.id}:${slot}`)) continue;
      created.push(makeDose(med, dateISO, slot));
    }
  }
  return created;
}

/**
 * Cierra los días pasados: lo que quedó pendiente en un día que ya terminó
 * se marca como omitido (RF-4.4).
 *
 * Sólo alcanza a días anteriores a hoy. Dentro del día en curso, marcar
 * omitida es trabajo del motor de escalamiento, que esta demo no incluye:
 * dar por omitida una dosis de las 14:00 a las 15:01 sin haber mandado ni un
 * recordatorio sería mentirle al cuidador.
 */
function sweepClosedDays(doses: Dose[], today: string): Dose[] {
  return doses
    .filter((dose) => dose.status === "pending" && dose.date < today)
    .map((dose) => ({ ...dose, status: "missed" as const }));
}

// --- Semilla ----------------------------------------------------------------

function buildSeedDoses(medications: Medication[], now: Date): Dose[] {
  const today = todayISO(now);
  const currentTime = nowTime(now);
  const doses: Dose[] = [];

  // La última franja que ya pasó y que además tiene dosis hoy queda
  // pendiente, para que la pantalla del paciente siempre tenga algo para
  // confirmar sin importar la hora a la que se abra la demo. Mirar sólo el
  // reloj no alcanza: si la franja de las 17:00 no tiene medicación ese día,
  // dejarla "abierta" no deja nada en pantalla.
  const slotsToday = new Set(
    medications
      .filter((med) => isScheduledOn(med, today))
      .flatMap((med) => med.slots),
  );
  const openSlot =
    SLOT_ORDER.filter(
      (slot) => slotsToday.has(slot) && SLOT_TIME[slot] <= currentTime,
    ).at(-1) ?? null;

  for (let offset = -SEED_HISTORY_DAYS; offset <= 0; offset += 1) {
    const date = addDays(today, offset);

    for (const med of medications) {
      if (!isScheduledOn(med, date)) continue;

      for (const slot of med.slots) {
        const dose = makeDose(med, date, slot);

        if (offset === 0) {
          const isClosed =
            openSlot !== null && SLOT_TIME[slot] < SLOT_TIME[openSlot];
          if (isClosed) markTaken(dose, 4);
          doses.push(dose);
          continue;
        }

        // Historial con dos huecos deliberados, para que el gráfico de 7 días
        // y el centro de alertas tengan contenido real que mostrar.
        if (offset === -2 && slot === "noon") {
          dose.status = "missed";
        } else if (offset === -1 && slot === "night") {
          markTaken(dose, 38); // cae en la ventana de "tomada tarde"
        } else if (offset === -SEED_HISTORY_DAYS && slot === "morning") {
          markTaken(dose, 24, "caregiver"); // corrección manual de Marcela
        } else {
          markTaken(dose, 6);
        }
        doses.push(dose);
      }
    }
  }

  return doses;
}

function markTaken(dose: Dose, minutesAfter: number, by: Actor = "patient") {
  const at = new Date(
    instantFor(dose.date, dose.scheduledTime).getTime() + minutesAfter * 60000,
  );
  dose.status = minutesAfter >= LATE_AFTER_MINUTES ? "late" : "taken";
  dose.confirmedAt = at.toISOString();
  dose.confirmedBy = by;
}

// --- Estado -----------------------------------------------------------------

/**
 * Serializa las lecturas de estado.
 *
 * `loadState` es read-modify-write: siembra si la tabla está vacía y
 * materializa las dosis que faltan. Dos requests en paralelo (el panel y el
 * prefetch de la pantalla del paciente, por ejemplo) leerían los dos la tabla
 * vacía y sembrarían los dos. Ni Sheets ni un archivo JSON tienen
 * transacciones, así que la exclusión se resuelve acá.
 */
let chain: Promise<unknown> = Promise.resolve();

function serialized<T>(work: () => Promise<T>): Promise<T> {
  const result = chain.then(work, work);
  chain = result.catch(() => undefined);
  return result;
}

/**
 * Lee el estado completo, sembrando y poniéndolo al día si hace falta.
 * A la escala de la demo (un paciente, ~5 dosis por día) leer las tablas
 * enteras cuesta dos requests a Sheets y evita toda la complejidad de
 * consultar por rango.
 */
export function loadState(now: Date = new Date()): Promise<AppState> {
  return serialized(() => loadStateInner(now));
}

async function loadStateInner(now: Date): Promise<AppState> {
  const store = getStore();
  const today = todayISO(now);

  let [medications, doses] = await Promise.all([
    store.listMedications(),
    store.listDoses(),
  ]);

  if (medications.length === 0) {
    medications = buildSeedMedications(now);
    const seeded = buildSeedDoses(medications, now);
    await store.insertMedications(medications);
    await store.insertDoses(seeded);
    doses = seeded;
  }

  const created = materializeFor(today, medications, doses);
  if (created.length > 0) {
    await store.insertDoses(created);
    doses = [...doses, ...created];
  }

  const closed = sweepClosedDays(doses, today);
  if (closed.length > 0) {
    await store.updateDoses(closed);
    const byId = new Map(closed.map((dose) => [dose.id, dose]));
    doses = doses.map((dose) => byId.get(dose.id) ?? dose);
  }

  return { today, medications, doses };
}

export function joinDoses(
  doses: Dose[],
  medications: Medication[],
): DoseWithMedication[] {
  const byId = new Map(medications.map((med) => [med.id, med]));
  return doses
    .map((dose) => {
      const medication = byId.get(dose.medicationId);
      return medication ? { ...dose, medication } : null;
    })
    .filter((dose): dose is DoseWithMedication => dose !== null);
}

export function sortDoses(doses: DoseWithMedication[]): DoseWithMedication[] {
  return [...doses].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const bySlot = compareSlots(a.slot, b.slot);
    if (bySlot !== 0) return bySlot;
    return medicationTitle(a.medication).localeCompare(
      medicationTitle(b.medication),
      "es",
    );
  });
}

// --- Acciones ---------------------------------------------------------------

async function audit(entry: Omit<AuditEntry, "id" | "createdAt">) {
  await getStore().insertAudit([
    { ...entry, id: newId("aud"), createdAt: new Date().toISOString() },
  ]);
}

/**
 * Confirma una o más dosis (RF-3.3, RF-5.3).
 *
 * Es idempotente: confirmar dos veces la misma dosis no es un error ni
 * muestra un mensaje de "ya lo hiciste", que se lee como reto (PRD §10).
 */
export async function confirmDoses(
  doseIds: string[],
  actor: Actor,
  now: Date = new Date(),
): Promise<void> {
  const store = getStore();
  const state = await loadState(now);

  const targets = state.doses.filter(
    (dose) => doseIds.includes(dose.id) && dose.status !== "taken" && dose.status !== "late",
  );
  if (targets.length === 0) return;

  const updated = targets.map((dose) => {
    const elapsed = minutesSinceScheduled(dose.date, dose.scheduledTime, now);
    return {
      ...dose,
      status: (elapsed >= LATE_AFTER_MINUTES ? "late" : "taken") as Dose["status"],
      confirmedAt: now.toISOString(),
      confirmedBy: actor,
    };
  });
  await store.updateDoses(updated);

  // RF-7.2 — el stock se descuenta según las dosis efectivamente confirmadas.
  const consumed = new Map<string, number>();
  for (const dose of updated) {
    consumed.set(dose.medicationId, (consumed.get(dose.medicationId) ?? 0) + 1);
  }
  const restocked = state.medications
    .filter((med) => consumed.has(med.id))
    .map((med) => ({
      ...med,
      stockQty: Math.max(0, med.stockQty - (consumed.get(med.id) ?? 0)),
    }));
  if (restocked.length > 0) await store.updateMedications(restocked);

  for (const dose of updated) {
    await audit({
      actor,
      action: actor === "caregiver" ? "dose.corrected" : "dose.confirmed",
      entityType: "dose",
      entityId: dose.id,
      detail:
        actor === "caregiver"
          ? `Marcada como ${dose.status === "late" ? "tomada tarde" : "tomada"} desde el panel.`
          : `Confirmada por la paciente a las ${nowTime(now)}.`,
    });
  }
}

/** RF-3.4 — pospone 15 minutos, con un máximo de 2 posposiciones por dosis. */
export async function snoozeDoses(
  doseIds: string[],
  now: Date = new Date(),
): Promise<void> {
  const store = getStore();
  const state = await loadState(now);

  const updated = state.doses
    .filter(
      (dose) =>
        doseIds.includes(dose.id) &&
        dose.status === "pending" &&
        dose.snoozeCount < MAX_SNOOZES,
    )
    .map((dose) => ({
      ...dose,
      snoozeCount: dose.snoozeCount + 1,
      snoozedUntil: new Date(
        now.getTime() + SNOOZE_MINUTES * 60000,
      ).toISOString(),
    }));

  if (updated.length === 0) return;
  await store.updateDoses(updated);

  for (const dose of updated) {
    await audit({
      actor: "patient",
      action: "dose.snoozed",
      entityType: "dose",
      entityId: dose.id,
      detail: `Pospuesta ${dose.snoozeCount} de ${MAX_SNOOZES} veces.`,
    });
  }
}

export interface NewMedicationInput {
  name: string;
  dose: string;
  unit: Medication["unit"];
  instructions: string;
  slots: Slot[];
  frequency: Medication["frequency"];
  frequencyConfig: string;
  startDate: string;
  endDate: string | null;
  stockQty: number;
  stockCapacity: number;
}

/** RF-2.1 a RF-2.6 — alta de tratamiento. */
export async function createMedication(
  input: NewMedicationInput,
  now: Date = new Date(),
): Promise<Medication> {
  const store = getStore();
  // Sembrar antes de escribir: si no, el primer medicamento cargado a mano
  // dejaría la demo sin el tratamiento de base.
  await loadState(now);

  const medication: Medication = {
    ...input,
    id: newId("med"),
    photoUrl: null,
    active: true,
    createdAt: now.toISOString(),
  };
  await store.insertMedications([medication]);

  // Materializar el día en curso para que la dosis nueva aparezca en Hoy
  // sin esperar al día siguiente.
  const doses = await store.listDoses();
  const created = materializeFor(todayISO(now), [medication], doses);
  if (created.length > 0) await store.insertDoses(created);

  await audit({
    actor: "caregiver",
    action: "medication.created",
    entityType: "medication",
    entityId: medication.id,
    detail: `Alta de ${medicationTitle(medication)}.`,
  });

  return medication;
}

/** RF-7.4 — registrar una reposición de stock. */
export async function restockMedication(
  medicationId: string,
  amount: number,
  now: Date = new Date(),
): Promise<void> {
  const store = getStore();
  const state = await loadState(now);
  const med = state.medications.find((m) => m.id === medicationId);
  if (!med) throw new Error("No existe ese medicamento.");

  const stockQty = Math.max(0, med.stockQty + amount);
  await store.updateMedications([
    { ...med, stockQty, stockCapacity: Math.max(med.stockCapacity, stockQty) },
  ]);

  await audit({
    actor: "caregiver",
    action: "medication.restocked",
    entityType: "medication",
    entityId: med.id,
    detail: `Reposición de ${amount} unidades. Queda en ${stockQty}.`,
  });
}

export { MISSED_AFTER_MINUTES, LATE_AFTER_MINUTES };
