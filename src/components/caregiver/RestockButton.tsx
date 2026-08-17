"use client";

import { useState, useTransition } from "react";

import { restock } from "@/app/actions";

/** RF-7.4 — reposición en dos taps: abrir y elegir cantidad. */
const PRESETS = [10, 30, 60];

export function RestockButton({
  medicationId,
  medicationName,
}: {
  medicationId: string;
  medicationName: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Reponer stock de ${medicationName}`}
        className="min-h-[44px] whitespace-nowrap rounded-xs border border-indigo-border bg-white px-[14px] text-[12.5px] font-semibold text-indigo-primary hover:bg-indigo-soft md:min-h-0 md:py-[10px]"
      >
        Reponer
      </button>
    );
  }

  return (
    <div className="flex items-center gap-[6px]">
      {PRESETS.map((amount) => (
        <button
          key={amount}
          type="button"
          disabled={pending}
          aria-label={`Agregar ${amount} unidades de ${medicationName}`}
          onClick={() =>
            startTransition(async () => {
              await restock(medicationId, amount);
              setOpen(false);
            })
          }
          className="rounded-xs bg-indigo-primary px-[12px] py-[10px] text-[12.5px] font-semibold text-white disabled:opacity-50"
        >
          +{amount}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="rounded-xs border border-line-strong bg-white px-[10px] py-[10px] text-[12.5px] font-medium text-ink-3"
      >
        ✕<span className="sr-only">Cancelar reposición</span>
      </button>
    </div>
  );
}
