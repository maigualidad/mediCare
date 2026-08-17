/**
 * Modelo de dominio — MediControl
 * Sigue el núcleo definido en PRD §8.2, recortado al alcance de la demo:
 * un solo paciente, un solo cuidador, sin usuarios ni vinculación.
 */

export type Slot = "morning" | "noon" | "afternoon" | "night";

/**
 * RF-2.1 define mg/ml/comprimido/gota. Se agrega `mcg` porque hay medicación
 * habitual en este grupo (levotiroxina) que se dosifica en microgramos, y
 * mostrarla en mg sería un error de tres órdenes de magnitud.
 */
export type Unit = "mg" | "mcg" | "ml" | "comprimido" | "gota";

export const UNITS: Unit[] = ["mg", "mcg", "ml", "comprimido", "gota"];

export type Frequency = "daily" | "specific_days" | "interval" | "prn";

/** PRD RF-5.1. `late` es el `tomada_tarde` del PRD. */
export type DoseStatus = "pending" | "taken" | "late" | "missed";

export type Actor = "patient" | "caregiver";

/**
 * La dupla cuidador ↔ paciente (E1).
 *
 * Es una sola fila: la demo modela un paciente y un cuidador. Se carga desde
 * la pantalla de configuración inicial y es la fuente de verdad de los
 * nombres y teléfonos que aparecen en toda la app.
 *
 * No incluye contraseña a propósito — ver `createProfile` en service.ts.
 */
export interface Profile {
  id: string;
  caregiverName: string;
  caregiverEmail: string;
  caregiverPhone: string;
  patientName: string;
  /** YYYY-MM-DD, o "" si no se cargó. */
  patientBirthDate: string;
  patientPhone: string;
  /** Zona IANA. Ver la nota sobre su alcance en el README. */
  timezone: string;
  patientPhotoUrl: string | null;
  /** RF-1.3 — seis dígitos, válidos por 24 horas. */
  linkCode: string;
  linkCodeExpiresAt: string;
  createdAt: string;
}

export interface Medication {
  id: string;
  name: string;
  dose: string;
  unit: Unit;
  /** Texto libre corto que ve el paciente al momento de la toma (RF-2.6). */
  instructions: string;
  slots: Slot[];
  frequency: Frequency;
  /**
   * Config de la frecuencia (RF-2.5):
   * - `specific_days`: días de la semana como "1,3,5" (0 = domingo)
   * - `interval`: cada N días, como "2"
   * - resto: ""
   */
  frequencyConfig: string;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD o null = tratamiento crónico (RF-2.4). */
  endDate: string | null;
  stockQty: number;
  /** Tamaño del envase; define el 100% de la barra de nivel. */
  stockCapacity: number;
  photoUrl: string | null;
  active: boolean;
  createdAt: string;
}

export interface Dose {
  id: string;
  medicationId: string;
  /** YYYY-MM-DD en la zona horaria del paciente. */
  date: string;
  slot: Slot;
  /** HH:MM */
  scheduledTime: string;
  status: DoseStatus;
  confirmedAt: string | null;
  confirmedBy: Actor | null;
  snoozeCount: number;
  /**
   * Hasta cuándo la dosis queda fuera de pantalla por haber sido pospuesta.
   * Se cuenta desde el momento de posponer, no desde la hora programada: si
   * se contara desde la hora programada, tocar "Todavía no" tres horas tarde
   * no haría nada visible.
   */
  snoozedUntil: string | null;
  /**
   * Hasta dónde llegó el escalamiento de esta dosis (E4):
   *  0 · todavía no se avisó nada
   *  1 · push a la paciente (RF-4.1)
   *  2 · segunda push + SMS (RF-4.2)
   *  3 · aviso al cuidador (RF-4.3)
   *  4 · dada por omitida (RF-4.4)
   */
  escalationStage: number;
}

export type NotificationChannel = "push" | "sms" | "caregiver";

/**
 * Registro de lo que se avisó, a quién y por qué canal.
 *
 * Es la instrumentación que pide el PRD §12: `notification_sent` y
 * `sms_fallback_triggered` son las señales que detectan temprano el riesgo R4
 * —que las push simplemente no lleguen— y el costo del canal de SMS.
 */
export interface AppNotification {
  id: string;
  doseId: string;
  createdAt: string;
  channel: NotificationChannel;
  recipient: "patient" | "caregiver";
  body: string;
  /** En la demo siempre true: se registra el aviso, no se envía nada. */
  simulated: boolean;
}

/** RNF-3.3 — toda modificación de tratamiento y corrección manual queda registrada. */
export interface AuditEntry {
  id: string;
  createdAt: string;
  actor: Actor;
  action: string;
  entityType: "medication" | "dose" | "profile";
  entityId: string;
  detail: string;
}

/** Una dosis junto con el medicamento al que pertenece. */
export interface DoseWithMedication extends Dose {
  medication: Medication;
}
