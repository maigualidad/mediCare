import Link from "next/link";

import { PATIENT } from "@/lib/seed";

export type CaregiverView = "hoy" | "tratamientos" | "stock" | "historial";

const NAV: { key: CaregiverView; label: string }[] = [
  { key: "hoy", label: "Hoy" },
  { key: "tratamientos", label: "Tratamientos" },
  { key: "stock", label: "Stock" },
  { key: "historial", label: "Historial" },
];

export function Sidebar({
  active,
  medicationCount,
}: {
  active: CaregiverView;
  medicationCount: number;
}) {
  return (
    <aside className="flex w-[264px] flex-none flex-col gap-[28px] border-r border-line-sidebar bg-surface-2 px-[20px] py-[28px]">
      <div className="flex items-center gap-[10px] px-[6px]">
        <div className="flex h-[38px] w-[38px] items-center justify-center rounded-xs bg-indigo-primary text-[18px] font-bold text-white">
          M
        </div>
        <div>
          <div className="text-[16px] font-semibold leading-[1.1] text-ink">
            MediControl
          </div>
          <div className="text-[11px] tracking-[.04em] text-ink-muted">
            Panel del cuidador
          </div>
        </div>
      </div>

      <nav aria-label="Secciones del panel" className="flex flex-col gap-[6px]">
        {NAV.map((item) => {
          const isActive = item.key === active;
          return (
            <Link
              key={item.key}
              href={`/?vista=${item.key}`}
              aria-current={isActive ? "page" : undefined}
              className={`flex w-full items-center gap-[12px] rounded-sm px-[14px] py-[12px] text-[14px] ${
                isActive
                  ? "bg-indigo-primary font-semibold text-white"
                  : "font-medium text-ink-4 hover:bg-indigo-soft"
              }`}
            >
              {/* Decorativo. El label de texto siempre está presente (RNF-1.4). */}
              <span
                aria-hidden
                className="h-[8px] w-[8px] rounded-[3px] bg-current opacity-55"
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-[14px]">
        <div className="flex items-center gap-[12px] rounded-xl bg-indigo-soft p-[16px]">
          <div
            role="img"
            aria-label={`Foto de ${PATIENT.fullName}`}
            className="ph-stripe-indigo h-[44px] w-[44px] flex-none rounded-full"
          />
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-ink">
              {PATIENT.fullName}
            </div>
            <div className="text-[11.5px] text-ink-muted">
              {PATIENT.age} años · {medicationCount}{" "}
              {medicationCount === 1 ? "medicamento" : "medicamentos"}
            </div>
          </div>
        </div>
        <Link
          href="/paciente"
          className="w-full rounded-md bg-indigo-primary px-[14px] py-[14px] text-center text-[14px] font-semibold text-white shadow-indigo hover:bg-indigo-hover hover:text-white"
        >
          Ver pantalla de {PATIENT.name}
        </Link>
      </div>
    </aside>
  );
}
