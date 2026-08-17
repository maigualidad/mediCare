import { medicationDetail, medicationTitle } from "@/lib/display";
import { stageLabel } from "@/lib/escalation";
import { SLOT_SHORT } from "@/lib/slots";
import type {
  Alert,
  NotificationRow,
  SimulatorDose,
  TodayView as TodayViewModel,
} from "@/lib/views";

import { MedThumb } from "../MedThumb";
import { EscalationSimulator } from "./EscalationSimulator";
import { MarkTakenButton } from "./MarkTakenButton";
import { StatusChip } from "./StatusChip";

/**
 * Vista Hoy.
 *
 * Responde una sola pregunta: "¿qué pasó hoy?". Las métricas agregadas
 * (adherencia de 30 días, stock bajo) viven en Historial y en Stock — acá
 * agregaban superficie sin agregar decisión.
 */
export function TodayView({
  view,
  alerts,
  patientName,
  simulatorDoses,
  notifications,
}: {
  view: TodayViewModel;
  alerts: Alert[];
  patientName: string;
  simulatorDoses: SimulatorDose[];
  notifications: NotificationRow[];
}) {
  return (
    <>
      <section>
        <div className="relative flex items-center gap-[26px] overflow-hidden rounded-4xl bg-indigo-primary px-[28px] py-[22px]">
          <div
            aria-hidden
            className="absolute -right-[60px] -top-[70px] h-[230px] w-[230px] rounded-full bg-white/8"
          />
          <div
            aria-hidden
            className="absolute -bottom-[90px] right-[110px] h-[180px] w-[180px] rounded-full bg-white/7"
          />
          <div className="relative min-w-0 flex-1">
            <h2 className="m-0 text-[21px] font-bold leading-[1.25] tracking-[-.01em] text-white">
              {view.bandTitle}
            </h2>
            <p className="mt-[8px] max-w-[440px] text-[14px] leading-[1.5] text-white/82">
              {view.bandText}
            </p>
          </div>
        </div>
      </section>

      <section className="flex flex-wrap items-start gap-[22px]">
        <div className="min-w-0 flex-[1.35_1_460px]">
          <div className="mb-[14px] flex items-center justify-between">
            <h3 className="m-0 text-[19px] font-semibold text-ink">
              Dosis de hoy
            </h3>
            <span className="text-[13px] text-ink-muted">
              Podés corregir cualquier estado
            </span>
          </div>

          <div className="flex flex-col gap-[12px]">
            {view.doses.length === 0 ? (
              <p className="rounded-xl border border-line bg-surface-2 p-[18px] text-[14px] leading-[1.6] text-ink-5">
                Hoy no hay dosis programadas. Cargá un medicamento desde
                Tratamientos para empezar.
              </p>
            ) : (
              view.doses.map((dose) => (
                <div
                  key={dose.id}
                  className="flex flex-wrap items-center gap-x-[14px] gap-y-[12px] rounded-xl border border-line bg-surface-2 px-[16px] py-[14px] md:gap-x-[16px] md:px-[18px] md:py-[16px]"
                >
                  <div className="w-[38px] flex-none text-center text-[10.5px] font-bold tracking-[.06em] text-ink-5 md:w-[46px]">
                    {SLOT_SHORT[dose.slot]}
                  </div>
                  <MedThumb
                    size={52}
                    radius={14}
                    alt={`Foto de ${medicationTitle(dose.medication)}`}
                  />
                  <div className="min-w-[120px] flex-[1_1_150px]">
                    <div className="text-[15.5px] font-semibold text-ink">
                      {medicationTitle(dose.medication)}
                    </div>
                    <div className="text-[13px] text-ink-muted">
                      {medicationDetail(dose.medication)}
                    </div>
                    {/* Hasta dónde llegó el escalamiento de esta toma (E4). */}
                    {stageLabel(dose.escalationStage) ? (
                      <div className="mt-[3px] text-[12px] font-semibold text-amber-ink">
                        {stageLabel(dose.escalationStage)}
                      </div>
                    ) : null}
                  </div>
                  {/* Cuando envuelve, este grupo arranca en el margen
                      izquierdo: alineado a la derecha quedaba flotando solo. */}
                  <div className="flex w-full flex-none items-center gap-[12px] md:ml-auto md:w-auto">
                    <div className="w-[50px] text-[14px] font-semibold text-ink-3">
                      {dose.scheduledTime}
                    </div>
                    <StatusChip status={dose.status} width={116} />
                    {dose.status === "pending" || dose.status === "missed" ? (
                      <MarkTakenButton
                        doseId={dose.id}
                        medicationName={medicationTitle(dose.medication)}
                      />
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="flex flex-[1_1_320px] flex-col gap-[16px]">
          <div className="rounded-2xl bg-danger-bg-2 p-[22px]">
            <div className="mb-[14px] text-[16px] font-semibold text-ink">
              Centro de alertas
            </div>
            <div className="flex flex-col gap-[12px]">
              {alerts.length === 0 ? (
                <p className="text-[13px] leading-[1.6] text-ink-5">
                  Sin novedades. El silencio es la señal de que todo está bien.
                </p>
              ) : (
                alerts.slice(0, 3).map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-md bg-white px-[16px] py-[14px]"
                  >
                    <div className="text-[14px] font-semibold text-ink">
                      {alert.title} · {alert.when}
                    </div>
                    <div className="mt-[3px] text-[12.5px] text-ink-5">
                      {alert.detail}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {notifications.length > 0 ? (
            <div className="rounded-2xl border border-line bg-surface-2 p-[22px]">
              <div className="text-[14.5px] font-semibold text-ink">
                Avisos del día
              </div>
              <div className="mt-[12px] flex flex-col gap-[10px]">
                {notifications.map((notification) => (
                  <div key={notification.id}>
                    <div className="text-[12.5px] font-semibold text-indigo-primary">
                      {notification.when} · {notification.channel}
                    </div>
                    <div className="mt-[2px] text-[12.5px] leading-[1.5] text-ink-5">
                      {notification.body}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <EscalationSimulator doses={simulatorDoses} />

          <div className="rounded-2xl border border-line bg-surface-2 p-[22px]">
            <div className="text-[14.5px] font-semibold text-ink">
              Registro declarativo
            </div>
            <p className="mt-[6px] text-[12.5px] leading-[1.5] text-ink-5">
              MediControl registra lo que {patientName} confirma. No puede
              verificar la toma física del medicamento.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
