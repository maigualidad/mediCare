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
      <section className="rounded-4xl border border-line bg-surface-2 px-[28px] py-[26px]">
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
                <div className="text-[15px] font-semibold text-ink">
                  {row.title}
                </div>
                <div className="text-[12.5px] text-ink-muted">
                  {row.schedule}
                </div>
              </div>
              <div className="ml-auto flex items-center gap-[16px]">
                {/* RF-7.3 — menos de 5 unidades se lee en rojo. */}
                <div
                  className="w-[80px] text-[13px]"
                  style={{
                    color: row.lowStock ? "#E5484D" : "#5A5F7A",
                    fontWeight: row.lowStock ? 700 : 500,
                  }}
                >
                  {row.stockLabel}
                </div>
                <div className="w-[132px] whitespace-nowrap rounded-xs bg-success-bg px-[12px] py-[8px] text-center text-[12.5px] font-semibold text-success">
                  {row.adherenceLabel}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-[22px] rounded-4xl border border-line bg-surface-2 px-[30px] py-[28px]">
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
          <div className="flex items-center gap-[18px]">
            <Legend color="#4C46E8" label="Día completo" />
            <Legend color="#F2B84B" label="Con omisión" />
            <Legend color="#C9C7FA" label="En curso" />
          </div>
        </div>

        <div className="flex items-end gap-[10px]">
          {view.week.map((day) => (
            <div
              key={day.date}
              className="flex min-w-0 flex-[1_1_0] flex-col items-center gap-[14px] rounded-xl px-[8px] py-[18px]"
              style={{ background: day.isToday ? "#F5F5FF" : "transparent" }}
            >
              <div className="text-[15px] font-bold text-ink">
                {day.percent}%
              </div>
              <div className="flex h-[112px] w-full max-w-[66px] items-end overflow-hidden rounded-md bg-line-track">
                <div
                  className="w-full rounded-md"
                  style={{ height: `${day.percent}%`, background: day.color }}
                />
              </div>
              <div className="whitespace-nowrap text-center">
                <div
                  className="text-[13.5px]"
                  style={{
                    fontWeight: day.isToday ? 700 : 600,
                    color: day.isToday ? "#4C46E8" : "#1B1B2F",
                  }}
                >
                  {day.weekday} {day.isToday ? "" : day.dayNumber}
                </div>
                <div className="mt-[3px] text-[12px] text-ink-muted">
                  {day.completed}/{day.scheduled}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-4xl border border-line bg-surface-2 px-[28px] py-[26px]">
        <h3 className="m-0 mb-[16px] text-[19px] font-semibold text-ink">
          Registro de dosis
        </h3>
        <div className="flex flex-col gap-[10px]">
          {view.log.map((row) => (
            <div
              key={row.dose.id}
              className="flex flex-wrap items-center gap-[16px] rounded-lg border border-line bg-white px-[18px] py-[14px]"
            >
              <div className="w-[120px] text-[13px] font-medium text-ink-muted">
                {row.when}
              </div>
              <div className="min-w-0 flex-[1_1_200px] text-[14.5px] font-semibold text-ink">
                {medicationTitle(row.dose.medication)}
              </div>
              <StatusChip status={row.dose.status} width={120} />
              <div className="flex-[0_1_200px] text-[12.5px] text-ink-muted">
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
