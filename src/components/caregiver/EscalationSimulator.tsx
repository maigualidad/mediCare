"use client";

import { useTransition } from "react";

import { simulateEscalation } from "@/app/actions";
import { ESCALATION, MAX_STAGE } from "@/lib/escalation";

/**
 * Simulador del motor de recordatorios (E4).
 *
 * Está marcado como herramienta de demo a propósito. El escalamiento que
 * dispara es el real —los mismos pasos, los mismos textos, el mismo registro
 * en la planilla—; lo único que no existe todavía es el job que corra cada
 * minuto y lo dispare solo. Ese job es el componente que el PRD marca como
 * crítico (RNF-4.2), y no se puede fingir: o corre de fondo, o no existe.
 */
export function EscalationSimulator({
  doses,
}: {
  doses: { id: string; title: string; time: string; stage: number }[];
}) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="rounded-2xl border-2 border-dashed border-indigo-border bg-white p-[20px]">
      <div className="flex flex-wrap items-baseline gap-x-[8px]">
        <span className="text-[14.5px] font-semibold text-ink">
          Simulador de recordatorios
        </span>
        <span className="text-[12px] font-semibold uppercase tracking-[.06em] text-indigo-primary">
          demo
        </span>
      </div>
      <p className="mt-[6px] text-[12.5px] leading-[1.5] text-ink-5">
        Adelanta el reloj de una toma pendiente. Los avisos quedan registrados,
        no se envían: no hay push ni SMS conectados todavía.
      </p>

      {doses.length === 0 ? (
        <p className="mt-[14px] text-[12.5px] leading-[1.5] text-ink-5">
          No hay tomas pendientes para escalar.
        </p>
      ) : (
        <div className="mt-[14px] flex flex-col gap-[12px]">
          {doses.map((dose) => {
            const done = dose.stage >= MAX_STAGE;
            const next = ESCALATION.find((s) => s.stage === dose.stage + 1);
            return (
              <div key={dose.id} className="flex flex-col gap-[8px]">
                <div className="flex flex-wrap items-baseline justify-between gap-x-[10px]">
                  <span className="text-[13.5px] font-semibold text-ink">
                    {dose.title}
                  </span>
                  <span className="text-[12.5px] text-ink-muted">
                    {dose.time}
                  </span>
                </div>

                <div
                  className="flex gap-[4px]"
                  role="img"
                  aria-label={`Escalamiento en el paso ${dose.stage} de ${MAX_STAGE}`}
                >
                  {ESCALATION.map((step) => (
                    <span
                      key={step.stage}
                      className="h-[6px] flex-1 rounded-full"
                      style={{
                        background:
                          step.stage <= dose.stage
                            ? step.stage === MAX_STAGE
                              ? "#E5484D"
                              : "#4C46E8"
                            : "#EEEEF9",
                      }}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  disabled={pending || done}
                  onClick={() =>
                    startTransition(() => simulateEscalation(dose.id))
                  }
                  className="min-h-[44px] rounded-xs border border-indigo-border bg-white px-[14px] text-[12.5px] font-semibold text-indigo-primary disabled:border-line disabled:text-ink-muted md:min-h-0 md:py-[9px]"
                >
                  {done
                    ? "Escalamiento completo"
                    : pending
                      ? "Avanzando…"
                      : `Avanzar: ${next?.label ?? ""}`}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
