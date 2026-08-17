import type {
  Actor,
  AppNotification,
  AuditEntry,
  Dose,
  DoseStatus,
  Frequency,
  Medication,
  Profile,
  Slot,
  Unit,
} from "../types";

/**
 * Esquema de las tablas y su serialización a filas.
 *
 * Google Sheets es un store de strings sin tipos: toda la conversión vive
 * acá para que los drivers no tengan que saber nada del dominio, y para que
 * el driver local escriba exactamente la misma forma que el de Sheets.
 */

export const TABS = {
  profile: "profile",
  medications: "medications",
  doses: "doses",
  notifications: "notifications",
  audit_log: "audit_log",
} as const;

export type TabName = (typeof TABS)[keyof typeof TABS];

export const HEADERS: Record<TabName, string[]> = {
  profile: [
    "id",
    "caregiver_name",
    "caregiver_email",
    "caregiver_phone",
    "patient_name",
    "patient_birth_date",
    "patient_phone",
    "timezone",
    "patient_photo_url",
    "link_code",
    "link_code_expires_at",
    "created_at",
  ],
  medications: [
    "id",
    "name",
    "dose",
    "unit",
    "instructions",
    "slots",
    "frequency",
    "frequency_config",
    "start_date",
    "end_date",
    "stock_qty",
    "stock_capacity",
    "photo_url",
    "active",
    "created_at",
  ],
  doses: [
    "id",
    "medication_id",
    "date",
    "slot",
    "scheduled_time",
    "status",
    "confirmed_at",
    "confirmed_by",
    "snooze_count",
    "snoozed_until",
    "escalation_stage",
  ],
  notifications: [
    "id",
    "dose_id",
    "created_at",
    "channel",
    "recipient",
    "body",
    "simulated",
  ],
  audit_log: [
    "id",
    "created_at",
    "actor",
    "action",
    "entity_type",
    "entity_id",
    "detail",
  ],
};

// --- Helpers de coerción ----------------------------------------------------

function str(row: string[], i: number): string {
  return (row[i] ?? "").trim();
}

function nullable(row: string[], i: number): string | null {
  const v = str(row, i);
  return v === "" ? null : v;
}

function num(row: string[], i: number): number {
  const v = Number(str(row, i));
  return Number.isFinite(v) ? v : 0;
}

function bool(row: string[], i: number): boolean {
  return str(row, i).toUpperCase() === "TRUE";
}

function serialize(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (Array.isArray(value)) return value.join(",");
  return String(value);
}

function toRow(values: unknown[]): string[] {
  return values.map(serialize);
}

// --- profile ----------------------------------------------------------------

export function profileToRow(p: Profile): string[] {
  return toRow([
    p.id,
    p.caregiverName,
    p.caregiverEmail,
    p.caregiverPhone,
    p.patientName,
    p.patientBirthDate,
    p.patientPhone,
    p.timezone,
    p.patientPhotoUrl,
    p.linkCode,
    p.linkCodeExpiresAt,
    p.createdAt,
  ]);
}

export function profileFromRow(row: string[]): Profile {
  return {
    id: str(row, 0),
    caregiverName: str(row, 1),
    caregiverEmail: str(row, 2),
    caregiverPhone: str(row, 3),
    patientName: str(row, 4),
    patientBirthDate: str(row, 5),
    patientPhone: str(row, 6),
    timezone: str(row, 7),
    patientPhotoUrl: nullable(row, 8),
    linkCode: str(row, 9),
    linkCodeExpiresAt: str(row, 10),
    createdAt: str(row, 11),
  };
}

// --- medications ------------------------------------------------------------

export function medicationToRow(m: Medication): string[] {
  return toRow([
    m.id,
    m.name,
    m.dose,
    m.unit,
    m.instructions,
    m.slots,
    m.frequency,
    m.frequencyConfig,
    m.startDate,
    m.endDate,
    m.stockQty,
    m.stockCapacity,
    m.photoUrl,
    m.active,
    m.createdAt,
  ]);
}

export function medicationFromRow(row: string[]): Medication {
  return {
    id: str(row, 0),
    name: str(row, 1),
    dose: str(row, 2),
    unit: str(row, 3) as Unit,
    instructions: str(row, 4),
    slots: str(row, 5)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean) as Slot[],
    frequency: (str(row, 6) || "daily") as Frequency,
    frequencyConfig: str(row, 7),
    startDate: str(row, 8),
    endDate: nullable(row, 9),
    stockQty: num(row, 10),
    stockCapacity: num(row, 11),
    photoUrl: nullable(row, 12),
    active: bool(row, 13),
    createdAt: str(row, 14),
  };
}

// --- doses ------------------------------------------------------------------

export function doseToRow(d: Dose): string[] {
  return toRow([
    d.id,
    d.medicationId,
    d.date,
    d.slot,
    d.scheduledTime,
    d.status,
    d.confirmedAt,
    d.confirmedBy,
    d.snoozeCount,
    d.snoozedUntil,
    d.escalationStage,
  ]);
}

export function doseFromRow(row: string[]): Dose {
  return {
    id: str(row, 0),
    medicationId: str(row, 1),
    date: str(row, 2),
    slot: str(row, 3) as Slot,
    scheduledTime: str(row, 4),
    status: (str(row, 5) || "pending") as DoseStatus,
    confirmedAt: nullable(row, 6),
    confirmedBy: nullable(row, 7) as Actor | null,
    snoozeCount: num(row, 8),
    snoozedUntil: nullable(row, 9),
    escalationStage: num(row, 10),
  };
}

// --- notifications ----------------------------------------------------------

export function notificationToRow(n: AppNotification): string[] {
  return toRow([
    n.id,
    n.doseId,
    n.createdAt,
    n.channel,
    n.recipient,
    n.body,
    n.simulated,
  ]);
}

export function notificationFromRow(row: string[]): AppNotification {
  return {
    id: str(row, 0),
    doseId: str(row, 1),
    createdAt: str(row, 2),
    channel: str(row, 3) as AppNotification["channel"],
    recipient: str(row, 4) as AppNotification["recipient"],
    body: str(row, 5),
    simulated: bool(row, 6),
  };
}

// --- audit_log --------------------------------------------------------------

export function auditToRow(e: AuditEntry): string[] {
  return toRow([
    e.id,
    e.createdAt,
    e.actor,
    e.action,
    e.entityType,
    e.entityId,
    e.detail,
  ]);
}

export function auditFromRow(row: string[]): AuditEntry {
  return {
    id: str(row, 0),
    createdAt: str(row, 1),
    actor: str(row, 2) as Actor,
    action: str(row, 3),
    entityType: str(row, 4) as AuditEntry["entityType"],
    entityId: str(row, 5),
    detail: str(row, 6),
  };
}
