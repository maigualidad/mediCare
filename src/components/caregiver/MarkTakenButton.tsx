"use client";

import { useTransition } from "react";

import { confirmAsCaregiver } from "@/app/actions";

/**
 * Corrección manual desde el panel (RF-5.3).
 * "Me dijo por teléfono que la tomó" es un caso real y frecuente; queda
 * registrado en el audit log con autor y timestamp.
 */
export function MarkTakenButton({
  doseId,
  label = "Marcar tomada",
  medicationName,
}: {
  doseId: string;
  label?: string;
  medicationName: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Marcar ${medicationName} como tomada`}
      onClick={() => startTransition(() => confirmAsCaregiver([doseId]))}
      className="min-h-[44px] whitespace-nowrap rounded-xs border border-indigo-border bg-white px-[14px] text-[12.5px] font-semibold text-indigo-primary hover:bg-indigo-soft disabled:opacity-50 md:min-h-0 md:py-[9px]"
    >
      {pending ? "Guardando…" : label}
    </button>
  );
}
