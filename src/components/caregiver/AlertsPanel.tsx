"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { confirmAsCaregiver } from "@/app/actions";
import type { Alert } from "@/lib/views";

/**
 * Centro de alertas (RF-6.2).
 *
 * Único punto de entrada, arriba a la derecha, con contador. No ocupa lugar
 * en la navegación lateral: tenerlo en los dos lados duplicaba el acceso sin
 * agregar nada.
 */
export function AlertsPanel({ alerts }: { alerts: Alert[] }) {
  const [open, setOpen] = useState(false);
  const [resolved, setResolved] = useState<string[]>([]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  // Esc cierra y el foco vuelve al botón que abrió, como pide el handoff.
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => {
    setOpen(false);
    openerRef.current?.focus();
  };

  const visible = alerts.filter((alert) => !resolved.includes(alert.id));
  const pendingCount = visible.filter((alert) => alert.tone === "red").length;

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        className="flex items-center gap-[8px] rounded-sm bg-indigo-soft px-[16px] py-[11px] text-[13.5px] font-semibold text-indigo-primary"
      >
        Alertas
        {pendingCount > 0 ? (
          <span className="rounded-[20px] bg-danger px-[7px] py-[1px] text-[11px] text-white">
            {pendingCount}
          </span>
        ) : null}
      </button>

      {open ? (
        // En teléfono cubre la pantalla; en escritorio, sólo el área de
        // contenido, para que la navegación lateral siga a la vista.
        <div className="fixed inset-0 z-40 flex justify-end bg-[rgba(27,27,47,.28)] md:absolute md:z-20">
          <button
            type="button"
            aria-label="Cerrar alertas"
            onClick={close}
            className="absolute inset-0 cursor-default"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Centro de alertas"
            className="relative flex h-full w-[400px] max-w-[90%] flex-col gap-[20px] overflow-auto border-l border-line bg-white p-[20px] shadow-drawer md:max-w-[88%] md:p-[28px]"
          >
            <div className="flex items-start justify-between gap-[16px]">
              <div>
                <div className="text-[20px] font-bold text-ink">Alertas</div>
                <div className="mt-[4px] text-[13px] text-ink-muted">
                  {pendingCount === 0
                    ? "Nada sin resolver"
                    : `${pendingCount} sin resolver`}
                </div>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                className="rounded-xs border border-line-strong bg-white px-[14px] py-[9px] text-[13px] font-medium text-ink-3"
              >
                Cerrar
              </button>
            </div>

            <div className="flex flex-col gap-[12px]">
              {visible.length === 0 ? (
                <p className="text-[13.5px] leading-[1.6] text-ink-5">
                  No hay alertas. Cuando algo necesite tu atención aparece acá.
                </p>
              ) : (
                visible.map((alert) => (
                  <AlertCard
                    key={alert.id}
                    alert={alert}
                    onResolve={() =>
                      setResolved((current) => [...current, alert.id])
                    }
                  />
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function AlertCard({
  alert,
  onResolve,
}: {
  alert: Alert;
  onResolve: () => void;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex gap-[12px] rounded-lg border border-line p-[16px_18px]">
      <div
        aria-hidden
        className="mt-[7px] h-[10px] w-[10px] flex-none rounded-full"
        style={{
          background: alert.tone === "red" ? "#E5484D" : "#4C46E8",
        }}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-[10px]">
          <div className="text-[14.5px] font-semibold text-ink">
            {alert.title}
          </div>
          <div className="whitespace-nowrap text-[12px] text-ink-muted">
            {alert.when}
          </div>
        </div>
        <div className="mt-[5px] text-[13px] leading-[1.5] text-ink-5">
          {alert.detail}
        </div>
        <div className="mt-[12px] flex gap-[10px]">
          {alert.doseId ? (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await confirmAsCaregiver([alert.doseId as string]);
                  onResolve();
                })
              }
              className="min-h-[44px] rounded-xs bg-indigo-primary px-[14px] text-[12.5px] font-semibold text-white disabled:opacity-50 md:min-h-0 md:py-[9px]"
            >
              {pending ? "Guardando…" : "Marcar tomada"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onResolve}
            className="min-h-[44px] rounded-xs border border-line-strong bg-white px-[14px] text-[12.5px] font-medium text-ink-3 md:min-h-0 md:py-[9px]"
          >
            Resolver
          </button>
        </div>
      </div>
    </div>
  );
}
