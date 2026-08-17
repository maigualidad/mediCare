"use server";

import { revalidatePath } from "next/cache";

import { todayISO } from "@/lib/dates";
import {
  confirmDoses,
  createMedication,
  restockMedication,
  snoozeDoses,
  type NewMedicationInput,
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

export type CreateMedicationResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Alta de tratamiento (RF-2.1 a RF-2.6).
 *
 * La validación mínima antes de activar es nombre, dosis y al menos una
 * franja. Lo demás tiene default razonable.
 */
export async function createMedicationAction(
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

  await createMedication(input);
  revalidateAll();
  return { ok: true };
}
