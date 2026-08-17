"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { forgetRole } from "@/app/actions";
import type { PatientView } from "@/lib/views";

import { PatientScreen } from "./PatientScreen";

/**
 * Andamio de demo alrededor de la pantalla del paciente.
 *
 * La pantalla real no tiene navegación ni configuración (RF-3.1), así que la
 * vuelta al panel y el control de escala viven en una barra aparte, fuera del
 * marco del producto. En la PWA instalada esta barra no existe.
 *
 * La escala llega a 140%, como quedó definido en PRD §16.3.
 */

const SCALES = [
  { value: 1, label: "100%" },
  { value: 1.2, label: "120%" },
  { value: 1.4, label: "140%" },
];

export function PatientDemoShell({
  view,
  patientName,
}: {
  view: PatientView;
  patientName: string;
}) {
  const router = useRouter();
  const [scale, setScale] = useState(1);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <div className="page-gradient border-b border-[#DCDCF7] px-[16px] py-[10px] md:px-[28px] md:py-[12px]">
        <div className="mx-auto flex max-w-[900px] flex-wrap items-center justify-between gap-[10px] md:gap-[12px]">
          <span className="hidden text-[13px] font-medium text-ink-5 sm:inline">
            Vista del paciente · pantalla única
          </span>

          {/* Envuelve en dos filas cuando no entra: son tres controles y en
              un teléfono angosto no caben en una sola línea. */}
          <div className="flex flex-1 flex-wrap items-center justify-between gap-[8px] sm:flex-none sm:justify-end sm:gap-[12px]">
            <div
              role="group"
              aria-label="Tamaño del texto"
              className="flex items-center gap-[6px]"
            >
              <span className="text-[13px] text-ink-5">Texto</span>
              {SCALES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={scale === option.value}
                  onClick={() => setScale(option.value)}
                  className={`rounded-xs px-[10px] py-[6px] text-[12.5px] font-semibold ${
                    scale === option.value
                      ? "bg-indigo-primary text-white"
                      : "border border-line-strong bg-white text-ink-3"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <Link
              href="/?vista=hoy"
              className="whitespace-nowrap rounded-sm border border-line-strong bg-white px-[12px] py-[9px] text-[12.5px] font-medium text-ink-3 md:px-[16px] md:py-[10px] md:text-[13.5px]"
            >
              Volver al panel
            </Link>

            {/* Olvida el rol del dispositivo para poder mostrar la
                vinculación otra vez. En el producto real no existiría. */}
            <button
              type="button"
              onClick={() =>
                startTransition(async () => {
                  await forgetRole();
                  router.push("/bienvenida");
                })
              }
              disabled={pending}
              className="whitespace-nowrap rounded-sm border border-line-strong bg-white px-[12px] py-[9px] text-[12.5px] font-medium text-ink-3 disabled:opacity-50 md:px-[16px] md:py-[10px] md:text-[13.5px]"
            >
              Volver al inicio
            </button>
          </div>
        </div>
      </div>

      <PatientScreen view={view} patientName={patientName} scale={scale} />
    </>
  );
}
