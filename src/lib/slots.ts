import type { Slot } from "./types";

/**
 * Franjas nombradas (RF-2.3).
 * "Cada 8 horas" es una instrucción médica, no un modelo mental de usuario:
 * las franjas se anclan a rutinas reales y por eso se recuerdan mejor.
 *
 * En el producto real la hora de cada franja es configurable por paciente.
 * En la demo son constantes.
 */
export const SLOT_TIME: Record<Slot, string> = {
  morning: "08:00",
  noon: "14:00",
  afternoon: "17:00",
  night: "22:00",
};

export const SLOT_LABEL: Record<Slot, string> = {
  morning: "Mañana",
  noon: "Mediodía",
  afternoon: "Tarde",
  night: "Noche",
};

/** Etiqueta corta de la columna izquierda en "Dosis de hoy". */
export const SLOT_SHORT: Record<Slot, string> = {
  morning: "MAÑ",
  noon: "MED",
  afternoon: "TAR",
  night: "NOC",
};

/** Cómo nombra el paciente la toma: "tu pastilla de la mañana". */
export const SLOT_NATURAL: Record<Slot, string> = {
  morning: "de la mañana",
  noon: "del mediodía",
  afternoon: "de la tarde",
  night: "de la noche",
};

export const SLOT_ORDER: Slot[] = ["morning", "noon", "afternoon", "night"];

export function isSlot(value: string): value is Slot {
  return (SLOT_ORDER as string[]).includes(value);
}

export function compareSlots(a: Slot, b: Slot): number {
  return SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b);
}
