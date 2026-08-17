import { LOW_STOCK_DAYS } from "@/lib/service";
import type { StockItem } from "@/lib/views";

import { MedThumb } from "../MedThumb";
import { RestockButton } from "./RestockButton";

/** RF-7.1 a RF-7.4 — cantidad restante, barra de nivel y días que alcanza. */
export function StockView({ items }: { items: StockItem[] }) {
  const low = items.filter((item) => item.low);

  return (
    <section className="flex flex-col gap-[12px] rounded-4xl border border-line bg-surface-2 px-[16px] py-[18px] md:px-[28px] md:py-[26px]">
      {items.length === 0 ? (
        <p className="text-[14px] leading-[1.6] text-ink-5">
          Todavía no hay medicamentos cargados.
        </p>
      ) : null}

      {items.map((item) => (
        <div
          key={item.medication.id}
          className="flex flex-wrap items-center gap-[18px] rounded-xl border px-[20px] py-[18px]"
          style={{
            borderColor: item.low ? "#F6DFC2" : "#EFEFF9",
            background: item.low ? "#FFF7EE" : "#FFFFFF",
          }}
        >
          <MedThumb size={48} radius={14} alt={`Foto de ${item.title}`} />

          <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-[8px]">
            <div className="text-[15.5px] font-semibold text-ink">
              {item.title}
            </div>
            <div
              className="h-[8px] overflow-hidden rounded-[8px] bg-line-track"
              role="img"
              aria-label={`Nivel de stock: ${item.barPercent}%`}
            >
              <div
                className="h-full rounded-[8px]"
                style={{
                  width: `${item.barPercent}%`,
                  background: item.low ? "#E08A2E" : "#4C46E8",
                }}
              />
            </div>
          </div>

          <div className="flex w-full items-center gap-[12px] md:ml-auto md:w-auto md:gap-[16px]">
            <div className="flex-1 text-[14px] font-semibold text-ink md:w-[130px] md:flex-none">
              {item.leftLabel}
            </div>
            <div
              className="w-[124px] flex-none rounded-xs px-[12px] py-[8px] text-center text-[12.5px] font-semibold md:w-[130px]"
              style={{
                background: item.low ? "#FFE9EA" : "#F1F1FE",
                color: item.low ? "#E5484D" : "#4C46E8",
              }}
            >
              {daysLabel(item.daysLeft, item.low)}
            </div>
            <RestockButton
              medicationId={item.medication.id}
              medicationName={item.title}
            />
          </div>
        </div>
      ))}

      {low.length > 0 ? (
        <p className="sr-only">
          {low.length} medicamento{low.length === 1 ? "" : "s"} con menos de{" "}
          {LOW_STOCK_DAYS} días de stock.
        </p>
      ) : null}
    </section>
  );
}

function daysLabel(daysLeft: number, low: boolean): string {
  if (!Number.isFinite(daysLeft)) return "Según necesidad";
  if (daysLeft === 0) return "Sin stock";
  const noun = daysLeft === 1 ? "día" : "días";
  return low ? `Quedan ${daysLeft} ${noun}` : `Alcanza ${daysLeft} ${noun}`;
}
