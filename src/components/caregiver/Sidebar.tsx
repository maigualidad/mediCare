import Link from "next/link";

import { patientAge, patientFirstName } from "@/lib/display";
import type { Profile } from "@/lib/types";

export type CaregiverView =
  | "hoy"
  | "configuracion"
  | "tratamientos"
  | "stock"
  | "historial";

const NAV: { key: CaregiverView; label: string }[] = [
  { key: "hoy", label: "Hoy" },
  { key: "tratamientos", label: "Tratamientos" },
  { key: "stock", label: "Stock" },
  { key: "historial", label: "Historial" },
];

/** Cómo se lee la línea bajo el nombre: "74 años · 5 medicamentos". */
function patientSummary(profile: Profile, medicationCount: number): string {
  const age = patientAge(profile);
  const meds = `${medicationCount} ${
    medicationCount === 1 ? "medicamento" : "medicamentos"
  }`;
  return age !== null ? `${age} años · ${meds}` : meds;
}

/**
 * Navegación del panel.
 *
 * Dos formas para el mismo contenido: columna lateral en escritorio y barra
 * inferior en teléfono. La barra inferior es la convención donde el pulgar
 * llega, y mantiene la etiqueta de texto en cada ítem — nada de ☰ ni de
 * íconos sueltos que haya que interpretar.
 */
export function Sidebar({
  active,
  profile,
  medicationCount,
}: {
  active: CaregiverView;
  profile: Profile;
  medicationCount: number;
}) {
  return (
    <aside className="hidden w-[264px] flex-none flex-col gap-[28px] border-r border-line-sidebar bg-surface-2 px-[20px] py-[28px] md:flex">
      <Brand />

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
            aria-label={`Foto de ${profile.patientName}`}
            className="ph-stripe-indigo h-[44px] w-[44px] flex-none rounded-full"
          />
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-ink">
              {profile.patientName}
            </div>
            <div className="text-[11.5px] text-ink-muted">
              {patientSummary(profile, medicationCount)}
            </div>
          </div>
        </div>

        {/* En producción esta debería ser la vista de arranque cuando la
            dupla todavía no existe. Acá es una entrada más, para poder
            recorrer el flujo con la demo ya cargada. */}
        <Link
          href="/?vista=configuracion"
          aria-current={active === "configuracion" ? "page" : undefined}
          className={`w-full rounded-md border px-[14px] py-[13px] text-center text-[13.5px] font-medium ${
            active === "configuracion"
              ? "border-indigo-primary bg-indigo-soft text-indigo-primary"
              : "border-line-strong bg-white text-ink-3"
          }`}
        >
          Configuración inicial
        </Link>

        <Link
          href="/paciente"
          className="w-full rounded-md bg-indigo-primary px-[14px] py-[14px] text-center text-[14px] font-semibold text-white shadow-indigo hover:bg-indigo-hover hover:text-white"
        >
          Ver pantalla de {patientFirstName(profile)}
        </Link>
      </div>
    </aside>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-[10px] px-[6px]">
      <div className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-xs bg-indigo-primary text-[18px] font-bold text-white">
        M
      </div>
      <div className="min-w-0">
        <div className="text-[16px] font-semibold leading-[1.1] text-ink">
          MediControl
        </div>
        <div className="text-[11px] tracking-[.04em] text-ink-muted">
          Panel del cuidador
        </div>
      </div>
    </div>
  );
}

/** Cabecera de teléfono: identidad, quién es el paciente y los dos accesos secundarios. */
export function MobileHeader({
  active,
  profile,
  medicationCount,
}: {
  active: CaregiverView;
  profile: Profile;
  medicationCount: number;
}) {
  return (
    <header className="flex flex-col gap-[14px] border-b border-line bg-surface-2 px-[20px] py-[16px] md:hidden">
      <div className="flex items-center gap-[12px]">
        <div
          role="img"
          aria-label={`Foto de ${profile.patientName}`}
          className="ph-stripe-indigo h-[42px] w-[42px] flex-none rounded-full"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold text-ink">
            {profile.patientName}
          </div>
          <div className="truncate text-[12px] text-ink-muted">
            {patientSummary(profile, medicationCount)}
          </div>
        </div>
      </div>

      <div className="flex gap-[10px]">
        <Link
          href="/?vista=configuracion"
          aria-current={active === "configuracion" ? "page" : undefined}
          className={`flex min-h-[44px] flex-1 items-center justify-center rounded-sm border px-[12px] text-center text-[13px] font-medium ${
            active === "configuracion"
              ? "border-indigo-primary bg-indigo-soft text-indigo-primary"
              : "border-line-strong bg-white text-ink-3"
          }`}
        >
          Configuración
        </Link>
        <Link
          href="/paciente"
          className="flex min-h-[44px] flex-1 items-center justify-center rounded-sm bg-indigo-primary px-[12px] text-center text-[13px] font-semibold text-white hover:text-white"
        >
          Pantalla de {patientFirstName(profile)}
        </Link>
      </div>
    </header>
  );
}

/**
 * Navegación inferior fija.
 *
 * Cuatro destinos, cada uno con su etiqueta escrita. El alto mínimo de 56px
 * más el área segura del teléfono deja el objetivo táctil por encima de los
 * 44px recomendados incluso en pantallas con gesto de inicio.
 */
export function MobileNav({ active }: { active: CaregiverView }) {
  return (
    <nav
      aria-label="Secciones del panel"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {NAV.map((item) => {
        const isActive = item.key === active;
        return (
          <Link
            key={item.key}
            href={`/?vista=${item.key}`}
            aria-current={isActive ? "page" : undefined}
            className={`flex min-h-[56px] flex-1 flex-col items-center justify-center gap-[5px] px-[4px] text-[11.5px] ${
              isActive
                ? "font-semibold text-indigo-primary"
                : "font-medium text-ink-4"
            }`}
          >
            <span
              aria-hidden
              className={`h-[6px] w-[6px] rounded-full ${
                isActive ? "bg-indigo-primary" : "bg-transparent"
              }`}
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
