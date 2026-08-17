import { SLOT_LABEL, SLOT_TIME } from "./slots";
import type { DoseStatus, Medication, Profile } from "./types";

/** Helpers de presentación compartidos por servidor y cliente. */

/**
 * Cómo se dirige la app a la paciente.
 *
 * Siempre por el nombre de pila: "Hola, Elena" y no "Hola, Elena Vidal".
 * El nombre completo queda para el panel del cuidador y el PDF del médico.
 */
export function patientFirstName(profile: Profile): string {
  return profile.patientName.trim().split(/\s+/)[0] || "";
}

export function caregiverFirstName(profile: Profile): string {
  return profile.caregiverName.trim().split(/\s+/)[0] || "";
}

/** Edad cumplida, o null si no se cargó la fecha de nacimiento. */
export function patientAge(profile: Profile, now: Date = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(profile.patientBirthDate)) return null;

  const [year, month, day] = profile.patientBirthDate.split("-").map(Number);
  let age = now.getFullYear() - year;
  const beforeBirthday =
    now.getMonth() + 1 < month ||
    (now.getMonth() + 1 === month && now.getDate() < day);
  if (beforeBirthday) age -= 1;

  return age >= 0 && age < 130 ? age : null;
}

const MASS_UNITS = new Set(["mg", "mcg", "ml"]);

/**
 * Cómo se nombra el medicamento en pantalla.
 *
 * Con unidades de masa el número es parte de la identidad ("Enalapril 10 mg":
 * no es lo mismo que Enalapril 5). Con comprimidos o gotas el número es
 * cantidad, no identidad, y va en la línea de detalle.
 */
export function medicationTitle(med: Medication): string {
  if (MASS_UNITS.has(med.unit)) return `${med.name} ${med.dose} ${med.unit}`;
  return med.name;
}

/** "1 comprimido", "2 gotas", o null si la unidad ya está en el título. */
export function medicationQuantity(med: Medication): string | null {
  if (MASS_UNITS.has(med.unit)) return null;
  const amount = Number(med.dose);
  const plural = Number.isFinite(amount) && amount !== 1 ? "s" : "";
  return `${med.dose} ${med.unit}${plural}`;
}

/** Línea secundaria: "Con el desayuno · 1 comprimido". */
export function medicationDetail(med: Medication): string {
  return [med.instructions, medicationQuantity(med)].filter(Boolean).join(" · ");
}

/** "Mañana · 08:00 · diaria" */
export function scheduleSummary(med: Medication): string {
  const slots = med.slots
    .map((slot) => `${SLOT_LABEL[slot]} · ${SLOT_TIME[slot]}`)
    .join(" · ");
  return [slots, frequencyLabel(med)].filter(Boolean).join(" · ");
}

const WEEKDAY_SHORT = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

export function frequencyLabel(med: Medication): string {
  switch (med.frequency) {
    case "daily":
      return "diaria";
    case "specific_days": {
      const days = med.frequencyConfig
        .split(",")
        .map((n) => WEEKDAY_SHORT[Number(n)])
        .filter(Boolean);
      return days.length ? days.join("/") : "días específicos";
    }
    case "interval": {
      const n = Number(med.frequencyConfig) || 1;
      return n === 1 ? "diaria" : `cada ${n} días`;
    }
    case "prn":
      return "según necesidad";
  }
}

export const STATUS_META: Record<
  DoseStatus,
  { label: string; bg: string; color: string }
> = {
  taken: { label: "Tomada", bg: "#E4F6EF", color: "#0F9E7A" },
  late: { label: "Tomada tarde", bg: "#FFF4E9", color: "#B77A32" },
  missed: { label: "Omitida", bg: "#FFE9EA", color: "#E5484D" },
  pending: { label: "Pendiente", bg: "#F1F1FE", color: "#4C46E8" },
};

/** "22 comprimidos" — la unidad de stock siempre es la unidad física. */
export function stockLabel(med: Medication): string {
  const noun = med.unit === "gota" ? "gota" : "comprimido";
  const plural = med.stockQty === 1 ? "" : "s";
  return `${med.stockQty} ${noun}${plural}`;
}
