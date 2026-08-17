"use client";

import Link from "next/link";
import { useState } from "react";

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
  const [scale, setScale] = useState(1);

  return (
    <>
      <div className="page-gradient border-b border-[#DCDCF7] px-[28px] py-[12px]">
        <div className="mx-auto flex max-w-[900px] flex-wrap items-center justify-between gap-[12px]">
          <span className="text-[13px] font-medium text-ink-5">
            Vista del paciente · pantalla única
          </span>

          <div className="flex items-center gap-[12px]">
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
              className="rounded-sm border border-line-strong bg-white px-[16px] py-[10px] text-[13.5px] font-medium text-ink-3"
            >
              Volver al panel
            </Link>
          </div>
        </div>
      </div>

      <PatientScreen view={view} patientName={patientName} scale={scale} />
    </>
  );
}
