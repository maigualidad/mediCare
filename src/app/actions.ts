"use server";

import { revalidatePath } from "next/cache";

import { todayISO } from "@/lib/dates";
import { clearRole, writeRole } from "@/lib/role";
import {
  advanceEscalation,
  confirmDoses,
  createMedication,
  deleteMedication,
  regenerateLinkCode,
  restockMedication,
  saveProfile,
  setMedicationActive,
  snoozeDoses,
  updateMedication,
  verifyLinkCode,
  type LinkResult,
  type NewMedicationInput,
  type ProfileInput,
} from "@/lib/service";
import { isSlot } from "@/lib/slots";
import { UNITS, type Frequency, type Slot, type Unit } from "@/lib/types";

/**
 * Mutaciones. Toda escritura pasa por acá y ninguna toca el store en directo:
 * las credenciales de Google viven sólo del lado del servidor.
 */

function revalidateAll() {
  revalidatePath("/");
  revalidatePath("/paciente");
}

/** RF-5.3 — el cuidador corrige el estado de una dosis. */
export async function confirmAsCaregiver(doseIds: string[]) {
  await confirmDoses(doseIds, "caregiver");
  revalidateAll();
}

/** RF-3.3 — la paciente confirma su toma. Idempotente. */
export async function confirmAsPatient(doseIds: string[]) {
  await confirmDoses(doseIds, "patient");
  revalidateAll();
}

/** RF-3.4 — "Todavía no · avisame en 15 minutos". */
export async function snooze(doseIds: string[]) {
  await snoozeDoses(doseIds);
  revalidateAll();
}

/** RF-7.4 — reposición de stock en dos taps. */
export async function restock(medicationId: string, amount: number) {
  await restockMedication(medicationId, amount);
  revalidateAll();
}

/**
 * Guarda la configuración inicial (RF-1.2).
 *
 * Notá que `password` no aparece por ningún lado: el campo existe en el
 * formulario por fidelidad al diseño, pero no se envía ni se guarda.
 */
export async function saveSetup(input: ProfileInput) {
  const profile = await saveProfile(input);
  revalidateAll();
  return { patientName: profile.patientName };
}

/** RF-1.3 — "Generar uno nuevo". */
export async function regenerateCode(): Promise<{
  code: string;
  expiresAt: string;
}> {
  const profile = await regenerateLinkCode();
  revalidateAll();
  return { code: profile.linkCode, expiresAt: profile.linkCodeExpiresAt };
}

/**
 * RF-1.4 — la paciente ingresa el código y el dispositivo queda vinculado.
 *
 * El rol se graba recién cuando el flujo termina bien. Antes de eso la
 * pregunta "¿quién sos?" vuelve a aparecer, que es lo que permite corregir
 * una elección equivocada simplemente cerrando y volviendo a abrir.
 */
export async function linkDevice(code: string): Promise<LinkResult> {
  const result = await verifyLinkCode(code);
  if (result.ok) {
    await writeRole("patient");
    revalidateAll();
  }
  return result;
}

/**
 * Elección tentativa del rol de cuidador.
 *
 * Cookie de sesión: alcanza para recorrer el panel, y se borra al cerrar el
 * navegador. Así "cerrá y volvé a abrir" sigue devolviendo la pregunta, como
 * promete la pantalla de inicio.
 */
export async function chooseCaregiverRole() {
  await writeRole("caregiver", false);
  revalidateAll();
}

/** Al terminar la configuración la elección se vuelve definitiva. */
export async function claimCaregiverDevice() {
  await writeRole("caregiver", true);
  revalidateAll();
}

/**
 * Vuelve a la pantalla de inicio olvidando el rol.
 *
 * En el producto real esto no existiría del lado de la paciente. Acá hace
 * falta para poder mostrar el flujo completo más de una vez.
 */
export async function forgetRole() {
  await clearRole();
  revalidateAll();
}

/**
 * Avanza el escalamiento de una dosis un paso (E4).
 *
 * Lo que en producción dispara un job cada minuto, acá lo dispara el
 * cuidador desde el simulador. Los avisos quedan registrados, no se envían.
 */
export async function simulateEscalation(doseId: string) {
  await advanceEscalation(doseId);
  revalidateAll();
}

/** RF-2.7 — pausar o reanudar un tratamiento. */
export async function setActive(medicationId: string, active: boolean) {
  await setMedicationActive(medicationId, active);
  revalidateAll();
}

/** RF-2.7 — eliminar un tratamiento y su historial. */
export async function removeMedication(medicationId: string) {
  await deleteMedication(medicationId);
  revalidateAll();
}

export type CreateMedicationResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Alta y edición de tratamiento (RF-2.1 a RF-2.7).
 *
 * El mismo formulario sirve para los dos casos: si viene `medicationId`,
 * edita; si no, crea. La validación mínima antes de activar es nombre, dosis
 * y al menos una franja. Lo demás tiene default razonable.
 */
export async function saveMedicationAction(
  formData: FormData,
): Promise<CreateMedicationResult> {
  const name = String(formData.get("name") ?? "").trim();
  const dose = String(formData.get("dose") ?? "").trim();
  const slots = formData
    .getAll("slots")
    .map(String)
    .filter(isSlot) as Slot[];

  if (!name) return { ok: false, error: "Falta el nombre del medicamento." };
  if (!dose) return { ok: false, error: "Falta la dosis." };
  if (slots.length === 0) {
    return { ok: false, error: "Elegí al menos una franja del día." };
  }

  const rawUnit = String(formData.get("unit") ?? "mg");
  const unit: Unit = (UNITS as string[]).includes(rawUnit)
    ? (rawUnit as Unit)
    : "mg";

  const rawFrequency = String(formData.get("frequency") ?? "daily");
  const frequency: Frequency = (
    ["daily", "specific_days", "interval", "prn"] as string[]
  ).includes(rawFrequency)
    ? (rawFrequency as Frequency)
    : "daily";

  const startDate = String(formData.get("startDate") ?? "") || todayISO();
  const endDate = String(formData.get("endDate") ?? "").trim() || null;

  const stockQty = Math.max(0, Number(formData.get("stockQty")) || 0);

  const input: NewMedicationInput = {
    name,
    dose,
    unit,
    instructions: String(formData.get("instructions") ?? "").trim(),
    slots,
    frequency,
    frequencyConfig: String(formData.get("frequencyConfig") ?? "").trim(),
    startDate,
    endDate,
    stockQty,
    // Sin dato de envase, el stock cargado es el 100% de la barra de nivel.
    stockCapacity: Math.max(1, stockQty),
  };

  const medicationId = String(formData.get("medicationId") ?? "").trim();
  if (medicationId) {
    await updateMedication(medicationId, input);
  } else {
    await createMedication(input);
  }

  revalidateAll();
  return { ok: true };
}
