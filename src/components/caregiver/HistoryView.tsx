import Link from "next/link";

import { medicationTitle } from "@/lib/display";
import type { HistoryView as HistoryViewModel } from "@/lib/views";

import { MedThumb } from "../MedThumb";
import { StatusChip } from "./StatusChip";

/**
 * Historial.
 *
 * Las barras de 7 días reemplazan al calendario mensual: con un solo paciente
 * el semáforo del mes repetía la misma información sin habilitar ninguna
 * acción distinta (RF-6.3).
 */
export function HistoryView({ view }: { view: HistoryViewModel }) {
  return (
    <>
      <section className="rounded-4xl border border-line bg-surface-2 px-[16px] py-[20px] md:px-[28px] md:py-[26px]">
        <div className="mb-[18px] flex flex-wrap items-center justify-between gap-[14px]">
          <h3 className="m-0 text-[19px] font-semibold text-ink">
            Tratamiento vigente
          </h3>
          <Link
            href="/?vista=tratamientos"
            className="rounded-xs border border-indigo-border bg-white px-[16px] py-[10px] text-[13px] font-semibold text-indigo-primary"
          >
            Agregar medicamento
          </Link>
        </div>

        <div className="flex flex-col gap-[10px]">
          {view.treatments.map((row) => (
            <div
              key={row.medication.id}
              className="flex flex-wrap items-center gap-[16px] rounded-lg border border-line bg-white px-[18px] py-[14px]"
            >
              <MedThumb size={46} radius={14} alt={`Foto de ${row.title}`} />
              <div className="min-w-0 flex-[1_1_200px]">
                <div className="flex flex-wrap items-center gap-[8px]">
                  <span className="text-[15px] font-semibold text-ink">
                    {row.title}
                  </span>
                  {row.paused ? (
                    <span className="rounded-[8px] bg-amber-bg px-[8px] py-[2px] text-[11.5px] font-semibold text-amber-ink">
                      Pausado
                    </span>
                  ) : null}
                </div>
                <div className="text-[12.5px] text-ink-muted">
                  {row.schedule}
                </div>
              </div>
              <div className="flex w-full items-center gap-[12px] md:ml-auto md:w-auto md:gap-[16px]">
                {/* RF-7.3 — menos de 5 unidades se lee en rojo. */}
                <div
                  className="w-[70px] flex-none text-[13px] md:w-[80px]"
                  style={{
                    color: row.lowStock ? "#E5484D" : "#5A5F7A",
                    fontWeight: row.lowStock ? 700 : 500,
                  }}
                >
                  {row.stockLabel}
                </div>
                {/* Sin dosis resueltas todavía no hay adherencia que mostrar.
                    En verde se leería como un resultado bueno, y es un vacío. */}
                <div
                  className={`w-[132px] whitespace-nowrap rounded-xs px-[12px] py-[8px] text-center text-[12.5px] font-semibold ${
                    row.hasAdherence
                      ? "bg-success-bg text-success"
                      : "bg-indigo-soft text-ink-muted"
                  }`}
                >
                  {row.adherenceLabel}
                </div>
                {/* RF-2.7 — editar, pausar y eliminar viven en el mismo lugar
                    donde el cuidador ya está mirando el tratamiento. */}
                <Link
                  href={`/?vista=tratamientos&id=${row.medication.id}`}
                  aria-label={`Editar ${row.title}`}
                  className="flex min-h-[44px] flex-none items-center whitespace-nowrap rounded-xs border border-line-strong bg-white px-[14px] text-[12.5px] font-medium text-ink-3 md:min-h-0 md:py-[9px]"
                >
                  Editar
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-[18px] rounded-4xl border border-line bg-surface-2 px-[14px] py-[20px] md:gap-[22px] md:px-[30px] md:py-[28px]">
        <div className="flex flex-wrap items-end justify-between gap-[16px]">
          <div>
            <h3 className="m-0 text-[19px] font-semibold text-ink">
              Últimos 7 días
            </h3>
            <div className="mt-[4px] text-[13.5px] text-ink-muted">
              {view.rangeLabel} ·{" "}
              {view.missedThisWeek === 0
                ? "sin omisiones"
                : `${view.missedThisWeek} ${
                    view.missedThisWeek === 1 ? "omisión" : "omisiones"
                  }`}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[6px] md:gap-x-[18px]">
            <Legend color="#4C46E8" label="Día completo" />
            <Legend color="#F2B84B" label="Con omisión" />
            <Legend color="#C9C7FA" label="En curso" />
          </div>
        </div>

        <div className="flex items-end gap-[4px] md:gap-[10px]">
          {view.week.map((day) => (
            <div
              key={day.date}
              className="flex min-w-0 flex-[1_1_0] flex-col items-center gap-[10px] rounded-xl px-[2px] py-[12px] md:gap-[14px] md:px-[8px] md:py-[18px]"
              style={{ background: day.isToday ? "#F5F5FF" : "transparent" }}
            >
              <div className="text-[13px] font-bold text-ink md:text-[15px]">
                {day.percent}%
              </div>
              <div className="flex h-[88px] w-full max-w-[66px] items-end overflow-hidden rounded-md bg-line-track md:h-[112px]">
                <div
                  className="w-full rounded-md"
                  style={{ height: `${day.percent}%`, background: day.color }}
                />
              </div>
              <div className="text-center">
                {/* En teléfono el día y el número van uno debajo del otro:
                    "Lun 10" en una línea no entra en una séptima parte. */}
                <div
                  className="flex flex-col items-center leading-[1.25] md:flex-row md:justify-center md:gap-[4px]"
                  style={{
                    fontWeight: day.isToday ? 700 : 600,
                    color: day.isToday ? "#4C46E8" : "#1B1B2F",
                  }}
                >
                  {/* El número va siempre, también en "Hoy": si falta, esa
                      columna queda una línea más corta y desalinea el grupo. */}
                  <span className="text-[12px] md:text-[13.5px]">
                    {day.weekday}
                  </span>
                  <span className="text-[12px] md:text-[13.5px]">
                    {day.dayNumber}
                  </span>
                </div>
                <div className="mt-[3px] text-[11px] text-ink-muted md:text-[12px]">
                  {day.completed}/{day.scheduled}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-4xl border border-line bg-surface-2 px-[16px] py-[20px] md:px-[28px] md:py-[26px]">
        <h3 className="m-0 mb-[16px] text-[19px] font-semibold text-ink">
          Registro de dosis
        </h3>
        <div className="flex flex-col gap-[10px]">
          {view.log.map((row) => (
            <div
              key={row.dose.id}
              className="flex flex-wrap items-center gap-[16px] rounded-lg border border-line bg-white px-[18px] py-[14px]"
            >
              <div className="w-full text-[13px] font-medium text-ink-muted md:w-[120px]">
                {row.when}
              </div>
              <div className="min-w-0 flex-[1_1_200px] text-[14.5px] font-semibold text-ink">
                {medicationTitle(row.dose.medication)}
              </div>
              <StatusChip status={row.dose.status} width={120} />
              <div className="w-full text-[12.5px] text-ink-muted md:w-auto md:flex-[0_1_200px]">
                {row.note}
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-[8px] text-[12.5px] text-ink-4">
      <span
        aria-hidden
        className="h-[12px] w-[12px] rounded-[4px]"
        style={{ background: color }}
      />
      {label}
    </div>
  );
}
