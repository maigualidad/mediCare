import type { AuditEntry, Dose, Medication } from "../types";

/**
 * Contrato que cumplen los dos drivers (Google Sheets y archivo local).
 *
 * Deliberadamente chico y orientado a filas: es lo que Sheets sabe hacer.
 * No hay transacciones ni queries — a la escala de la demo (un paciente)
 * leer la tabla entera y filtrar en memoria es más simple y más barato que
 * cualquier alternativa.
 */
export interface Store {
  readonly driver: "sheets" | "local";

  listMedications(): Promise<Medication[]>;
  insertMedications(items: Medication[]): Promise<void>;
  /** Reemplaza filas existentes, casando por `id`. */
  updateMedications(items: Medication[]): Promise<void>;

  listDoses(): Promise<Dose[]>;
  insertDoses(items: Dose[]): Promise<void>;
  updateDoses(items: Dose[]): Promise<void>;

  listAudit(): Promise<AuditEntry[]>;
  insertAudit(items: AuditEntry[]): Promise<void>;
}

let counter = 0;

/** IDs cortos y legibles — se leen bien en la planilla. */
export function newId(prefix: string): string {
  counter = (counter + 1) % 1000;
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter
    .toString(36)
    .padStart(2, "0")}${random}`;
}
