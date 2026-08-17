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
import {
  caregiverFirstName,
  medicationTitle,
  patientFirstName,
} from "./display";
import {
  MAX_STAGE,
  notificationBody,
  stepFor,
} from "./escalation";
import {
  buildSeedMedications,
  buildSeedProfile,
  generateLinkCode,
  LINK_CODE_HOURS,
  SEED_HISTORY_DAYS,
} from "./seed";
import { compareSlots, SLOT_ORDER, SLOT_TIME } from "./slots";
import { getStore } from "./store";
import { newId } from "./store/driver";
import type {
  Actor,
  AppNotification,
  AuditEntry,
  Dose,
  DoseWithMedication,
  Medication,
  Profile,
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
  profile: Profile;
  medications: Medication[];
  doses: Dose[];
  notifications: AppNotification[];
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
    escalationStage: 0,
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
 * omitida es trabajo del escalamiento (`advanceEscalation`): dar por omitida
 * una dosis de las 14:00 a las 15:01 sin haber mandado ni un recordatorio
 * sería mentirle al cuidador.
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

  let [profiles, medications, doses, notifications] = await Promise.all([
    store.listProfiles(),
    store.listMedications(),
    store.listDoses(),
    store.listNotifications(),
  ]);

  let profile = profiles[0];
  if (!profile) {
    profile = buildSeedProfile(now);
    await store.insertProfiles([profile]);
  }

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

  return { today, profile, medications, doses, notifications };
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

/**
 * Deja las dosis de hoy en línea con cómo quedó el tratamiento.
 *
 * PRD §10: al editar un tratamiento a mitad del día, las dosis ya confirmadas
 * quedan intactas y sólo se regeneran las futuras. Por eso se borran las
 * pendientes de hoy y se vuelven a crear desde la definición nueva: lo que la
 * paciente ya confirmó es historia y no se toca ni se recalcula.
 *
 * Los días anteriores no se miran: el historial tiene que ser inmune a los
 * cambios posteriores del tratamiento.
 */
async function reconcileToday(
  medication: Medication,
  now: Date,
): Promise<void> {
  const store = getStore();
  const today = todayISO(now);
  const doses = await store.listDoses();

  const mine = doses.filter(
    (dose) => dose.medicationId === medication.id && dose.date === today,
  );

  const stale = mine.filter((dose) => dose.status === "pending");
  if (stale.length > 0) await store.deleteDoses(stale.map((dose) => dose.id));

  const kept = doses.filter((dose) => !stale.some((s) => s.id === dose.id));
  const created = materializeFor(today, [medication], kept);
  if (created.length > 0) await store.insertDoses(created);
}

/** RF-2.7 — editar un tratamiento. */
export async function updateMedication(
  medicationId: string,
  input: NewMedicationInput,
  now: Date = new Date(),
): Promise<Medication> {
  const store = getStore();
  const state = await loadState(now);
  const current = state.medications.find((med) => med.id === medicationId);
  if (!current) throw new Error("No existe ese medicamento.");

  const updated: Medication = { ...current, ...input };
  await store.updateMedications([updated]);
  await reconcileToday(updated, now);

  await audit({
    actor: "caregiver",
    action: "medication.updated",
    entityType: "medication",
    entityId: updated.id,
    detail: describeChanges(current, updated),
  });

  return updated;
}

/** Resume en una línea qué cambió, para que el audit log sirva de algo. */
function describeChanges(before: Medication, after: Medication): string {
  const changes: string[] = [];
  if (before.name !== after.name || before.dose !== after.dose || before.unit !== after.unit) {
    changes.push(`${medicationTitle(before)} → ${medicationTitle(after)}`);
  }
  if (before.slots.join(",") !== after.slots.join(",")) {
    changes.push(`franjas ${before.slots.join("/")} → ${after.slots.join("/")}`);
  }
  if (before.frequency !== after.frequency || before.frequencyConfig !== after.frequencyConfig) {
    changes.push("frecuencia");
  }
  if (before.instructions !== after.instructions) changes.push("indicación");
  if (before.stockQty !== after.stockQty) {
    changes.push(`stock ${before.stockQty} → ${after.stockQty}`);
  }
  if (before.endDate !== after.endDate) changes.push("fecha de fin");

  return changes.length > 0
    ? `Editado: ${changes.join("; ")}.`
    : `Editado ${medicationTitle(after)} sin cambios de valor.`;
}

/**
 * RF-2.7 — pausar o reanudar.
 *
 * Pausar no borra nada del historial: sólo deja de generar dosis y saca de
 * pantalla las que quedaban pendientes hoy, para que la paciente no vea una
 * toma que el cuidador ya decidió suspender.
 */
export async function setMedicationActive(
  medicationId: string,
  active: boolean,
  now: Date = new Date(),
): Promise<void> {
  const store = getStore();
  const state = await loadState(now);
  const current = state.medications.find((med) => med.id === medicationId);
  if (!current) throw new Error("No existe ese medicamento.");
  if (current.active === active) return;

  const updated: Medication = { ...current, active };
  await store.updateMedications([updated]);
  await reconcileToday(updated, now);

  await audit({
    actor: "caregiver",
    action: active ? "medication.resumed" : "medication.paused",
    entityType: "medication",
    entityId: updated.id,
    detail: `${active ? "Reanudado" : "Pausado"} ${medicationTitle(updated)}.`,
  });
}

/**
 * RF-2.7 — eliminar un tratamiento.
 *
 * Se lleva el historial del medicamento con él. Es deliberado: dejar las
 * dosis huérfanas las volvería invisibles en la app pero seguirían ocupando
 * la planilla, que es peor que borrarlas. Quien quiera conservar el registro
 * tiene "pausar".
 */
export async function deleteMedication(
  medicationId: string,
  now: Date = new Date(),
): Promise<void> {
  const store = getStore();
  const state = await loadState(now);
  const medication = state.medications.find((med) => med.id === medicationId);
  if (!medication) throw new Error("No existe ese medicamento.");

  const doseIds = state.doses
    .filter((dose) => dose.medicationId === medicationId)
    .map((dose) => dose.id);

  if (doseIds.length > 0) await store.deleteDoses(doseIds);
  await store.deleteMedications([medicationId]);

  await audit({
    actor: "caregiver",
    action: "medication.deleted",
    entityType: "medication",
    entityId: medicationId,
    detail: `Eliminado ${medicationTitle(medication)} y ${doseIds.length} ${
      doseIds.length === 1 ? "dosis" : "dosis"
    } de su historial.`,
  });
}

/**
 * Avanza una dosis un paso del escalamiento (E4).
 *
 * En el producto real esto lo dispara un job persistente que corre cada
 * minuto y compara la hora contra `scheduled_time` — el componente que el
 * PRD marca como crítico (RNF-4.2). Acá lo dispara el cuidador desde el
 * simulador: la lógica y el registro son los mismos, lo único que falta es
 * el reloj que lo llame solo.
 *
 * Los avisos se registran, no se envían: no hay push ni SMS conectados. La
 * columna `simulated` de la tabla lo deja explícito.
 */
export async function advanceEscalation(
  doseId: string,
  now: Date = new Date(),
): Promise<void> {
  const store = getStore();
  const state = await loadState(now);

  const dose = state.doses.find((d) => d.id === doseId);
  if (!dose) throw new Error("No existe esa dosis.");

  // Una dosis confirmada corta la cadena: no se le avisa nada a nadie.
  if (dose.status === "taken" || dose.status === "late") return;
  if (dose.escalationStage >= MAX_STAGE) return;

  const step = stepFor(dose.escalationStage + 1);
  if (!step) return;

  const medication = state.medications.find((m) => m.id === dose.medicationId);
  if (!medication) throw new Error("La dosis no tiene medicamento asociado.");

  const patientName = patientFirstName(state.profile);
  const caregiverName = caregiverFirstName(state.profile);
  const title = medicationTitle(medication);

  await store.insertNotifications(
    step.sends.map((send) => ({
      id: newId("ntf"),
      doseId: dose.id,
      createdAt: now.toISOString(),
      channel: send.channel,
      recipient: send.recipient,
      body: notificationBody(
        send.channel,
        patientName,
        caregiverName,
        title,
        dose.scheduledTime,
        step.stage,
      ),
      simulated: true,
    })),
  );

  // RF-4.4 — al llegar al último paso la dosis queda omitida.
  const updated: Dose = {
    ...dose,
    escalationStage: step.stage,
    status: step.stage >= MAX_STAGE ? "missed" : dose.status,
  };
  await store.updateDoses([updated]);

  await audit({
    actor: "caregiver",
    action:
      step.stage >= MAX_STAGE ? "dose.missed" : "notification.sent",
    entityType: "dose",
    entityId: dose.id,
    detail: `${step.label} · ${title} de las ${dose.scheduledTime}.`,
  });
}

export interface ProfileInput {
  caregiverName: string;
  caregiverEmail: string;
  caregiverPhone: string;
  patientName: string;
  patientBirthDate: string;
  patientPhone: string;
  timezone: string;
}

/**
 * Guarda la configuración inicial (RF-1.2).
 *
 * La contraseña del paso 1 se muestra en pantalla por fidelidad al diseño
 * pero no llega hasta acá y no se persiste. Escribir credenciales en una
 * planilla de Google —en claro, y en un documento compartido por link— es
 * exactamente el tipo de cosa que no se arregla después. La demo no tiene
 * login, así que tampoco hace falta.
 */
export async function saveProfile(
  input: ProfileInput,
  now: Date = new Date(),
): Promise<Profile> {
  const store = getStore();
  const state = await loadState(now);

  const profile: Profile = { ...state.profile, ...input };
  await store.updateProfiles([profile]);

  await audit({
    actor: "caregiver",
    action: "profile.updated",
    entityType: "profile",
    entityId: profile.id,
    detail: `Configuración de ${profile.caregiverName} y ${profile.patientName}.`,
  });

  return profile;
}

export type LinkResult =
  | { ok: true }
  | { ok: false; reason: "wrong" | "expired" };

/**
 * Vincula el dispositivo con el código de 6 dígitos (RF-1.4).
 *
 * La comparación pasa por el servidor a propósito: mandar el código al
 * navegador para validarlo ahí lo dejaría a la vista de cualquiera que abra
 * el código fuente de la página.
 */
export async function verifyLinkCode(
  code: string,
  now: Date = new Date(),
): Promise<LinkResult> {
  const state = await loadState(now);

  if (code !== state.profile.linkCode) return { ok: false, reason: "wrong" };

  const expiresAt = Date.parse(state.profile.linkCodeExpiresAt);
  if (Number.isFinite(expiresAt) && now.getTime() > expiresAt) {
    return { ok: false, reason: "expired" };
  }

  await audit({
    actor: "patient",
    action: "device.linked",
    entityType: "profile",
    entityId: state.profile.id,
    detail: "Dispositivo vinculado con el código de 6 dígitos.",
  });

  return { ok: true };
}

/** RF-1.3 — "Generar uno nuevo". El anterior deja de servir en el acto. */
export async function regenerateLinkCode(
  now: Date = new Date(),
): Promise<Profile> {
  const store = getStore();
  const state = await loadState(now);

  const profile: Profile = {
    ...state.profile,
    linkCode: generateLinkCode(),
    linkCodeExpiresAt: new Date(
      now.getTime() + LINK_CODE_HOURS * 3600 * 1000,
    ).toISOString(),
  };
  await store.updateProfiles([profile]);

  await audit({
    actor: "caregiver",
    action: "profile.link_code_regenerated",
    entityType: "profile",
    entityId: profile.id,
    detail: "Se generó un código de vinculación nuevo.",
  });

  return profile;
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
