import { addDays, todayISO } from "./dates";
import { newId } from "./store/driver";
import type { Medication } from "./types";

/**
 * Datos de arranque: el tratamiento de Elena tal como aparece en el prototipo
 * de diseño. Una demo que arranca vacía no se puede mostrar.
 *
 * Se cargan una sola vez, cuando la tabla `medications` está vacía. Si borrás
 * las filas de la planilla, vuelven a generarse en el próximo request.
 */

export const PATIENT = {
  name: "Elena",
  fullName: "Elena Vidal",
  age: 74,
  caregiverName: "Marcela",
  /** RF-3.10 — el botón de emergencia marca este número, sin confirmación. */
  caregiverPhone: "+541155550134",
} as const;

type SeedMedication = Omit<Medication, "id" | "createdAt" | "startDate">;

export const SEED_MEDICATIONS: SeedMedication[] = [
  {
    name: "Enalapril",
    dose: "10",
    unit: "mg",
    instructions: "Con el desayuno",
    slots: ["morning"],
    frequency: "daily",
    frequencyConfig: "",
    endDate: null,
    stockQty: 22,
    stockCapacity: 30,
    photoUrl: null,
    active: true,
  },
  {
    name: "Levotiroxina",
    dose: "75",
    unit: "mcg",
    instructions: "En ayunas, media hora antes del desayuno",
    slots: ["morning"],
    frequency: "daily",
    frequencyConfig: "",
    endDate: null,
    // Stock bajo a propósito: dispara la alerta de RF-7.3 y el rojo del panel.
    stockQty: 4,
    stockCapacity: 30,
    photoUrl: null,
    active: true,
  },
  {
    name: "Aspirina",
    dose: "100",
    unit: "mg",
    instructions: "Después del almuerzo",
    slots: ["noon"],
    frequency: "daily",
    frequencyConfig: "",
    endDate: null,
    stockQty: 30,
    stockCapacity: 30,
    photoUrl: null,
    active: true,
  },
  {
    name: "Calcio + D3",
    dose: "1",
    unit: "comprimido",
    instructions: "Con la merienda",
    slots: ["afternoon"],
    frequency: "specific_days",
    // Lunes, miércoles y viernes.
    frequencyConfig: "1,3,5",
    endDate: null,
    stockQty: 18,
    stockCapacity: 60,
    photoUrl: null,
    active: true,
  },
  {
    name: "Amlodipina",
    dose: "5",
    unit: "mg",
    instructions: "Antes de dormir",
    slots: ["night"],
    frequency: "daily",
    frequencyConfig: "",
    endDate: null,
    stockQty: 26,
    stockCapacity: 30,
    photoUrl: null,
    active: true,
  },
];

/** Días de historial que se generan hacia atrás para poblar el gráfico. */
export const SEED_HISTORY_DAYS = 6;

export function buildSeedMedications(now: Date = new Date()): Medication[] {
  // El tratamiento arranca antes que el historial, si no las dosis viejas
  // quedarían fuera del rango de vigencia.
  const startDate = addDays(todayISO(now), -SEED_HISTORY_DAYS);
  return SEED_MEDICATIONS.map((medication) => ({
    ...medication,
    id: newId("med"),
    startDate,
    createdAt: new Date(now.getTime()).toISOString(),
  }));
}
