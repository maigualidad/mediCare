import type { NotificationChannel } from "./types";

/**
 * Motor de recordatorios y escalamiento (E4).
 *
 * Los cuatro pasos del PRD, con sus tiempos:
 *
 *   0 → 1   a la hora        push a la paciente                    (RF-4.1)
 *   1 → 2   +15 minutos      segunda push + SMS a la paciente      (RF-4.2)
 *   2 → 3   +30 minutos      aviso al cuidador                     (RF-4.3)
 *   3 → 4   +60 minutos      la dosis se da por omitida            (RF-4.4)
 *
 * Confirmar la dosis en cualquier punto corta la cadena.
 *
 * Sobre por qué el SMS: la push sola no alcanza. En este grupo es frecuente
 * que las notificaciones estén desactivadas, que el teléfono esté en
 * silencio, o que la persona no reconozca el ícono. El SMS es el canal de
 * mayor confiabilidad porque es el que ya usan y el que sí miran (RF-4.1).
 */

export const MAX_STAGE = 4;

export interface EscalationStep {
  stage: number;
  /** Minutos desde la hora programada en que corresponde este paso. */
  afterMinutes: number;
  label: string;
  /** Qué se manda, a quién. Un paso puede disparar más de un aviso. */
  sends: { channel: NotificationChannel; recipient: "patient" | "caregiver" }[];
}

export const ESCALATION: EscalationStep[] = [
  {
    stage: 1,
    afterMinutes: 0,
    label: "Aviso a la paciente",
    sends: [{ channel: "push", recipient: "patient" }],
  },
  {
    stage: 2,
    afterMinutes: 15,
    label: "Segundo aviso + SMS",
    sends: [
      { channel: "push", recipient: "patient" },
      { channel: "sms", recipient: "patient" },
    ],
  },
  {
    stage: 3,
    afterMinutes: 30,
    label: "Aviso al cuidador",
    sends: [{ channel: "caregiver", recipient: "caregiver" }],
  },
  {
    stage: 4,
    afterMinutes: 60,
    label: "Dosis dada por omitida",
    sends: [{ channel: "caregiver", recipient: "caregiver" }],
  },
];

export function stepFor(stage: number): EscalationStep | null {
  return ESCALATION.find((step) => step.stage === stage) ?? null;
}

/** Cómo se lee el estado del escalamiento en el panel. */
export function stageLabel(stage: number): string | null {
  if (stage <= 0) return null;
  return stepFor(stage)?.label ?? null;
}

/** Texto del aviso, según canal y destinatario. */
export function notificationBody(
  channel: NotificationChannel,
  patientName: string,
  caregiverName: string,
  medicationTitle: string,
  time: string,
  stage: number,
): string {
  if (channel === "caregiver") {
    return stage >= MAX_STAGE
      ? `${patientName} no confirmó ${medicationTitle} de las ${time}. Quedó registrada como omitida.`
      : `${patientName} todavía no confirmó su medicación de las ${time}.`;
  }

  if (channel === "sms") {
    return `${patientName}, es hora de tu ${medicationTitle}. Abrí MediControl para confirmarla. Cualquier duda llamá a ${caregiverName}.`;
  }

  return `${patientName}, es hora de tu ${medicationTitle}.`;
}
