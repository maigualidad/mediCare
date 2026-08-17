"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { confirmAsPatient, snooze } from "@/app/actions";
import { medicationQuantity, medicationTitle } from "@/lib/display";
import { playConfirmationChime, vibrateConfirmation } from "@/lib/feedback";
import { SLOT_LABEL, SLOT_NATURAL } from "@/lib/slots";
import type { PatientView } from "@/lib/views";

import { MedThumb } from "../MedThumb";

/**
 * Pantalla del paciente.
 *
 * Una sola pantalla, una sola acción posible. Sin navegación, sin menús, sin
 * configuración y sin logout: si la paciente tiene que configurar algo, ya
 * perdimos. Toda la complejidad vive del lado del cuidador.
 *
 * Reglas duras que se respetan acá:
 *  - RNF-1.6: todo se resuelve con tap. Nada de swipe, long-press ni doble tap.
 *  - RNF-1.7: sin modales ni bottom sheets.
 *  - RNF-1.5: la única transición automática es confirmado → reposo.
 *  - RNF-1.8: nunca jerga de sistema, nunca un error de red en pantalla.
 */

/** Duración del estado de confirmación antes de volver al reposo. */
const CONFIRMED_MS = 2800;

export function PatientScreen({
  view,
  patientName,
  scale,
}: {
  view: PatientView;
  patientName: string;
  scale: number;
}) {
  const router = useRouter();
  const [confirmedPhrase, setConfirmedPhrase] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const px = (base: number) => Math.round(base * scale);

  const handleConfirm = () => {
    if (busy || view.dueGroup.length === 0) return;
    setBusy(true);

    // Optimistic UI (RNF-2.2): la pantalla responde antes de que la escritura
    // llegue al servidor. El estado de red nunca se le muestra a la paciente.
    setConfirmedPhrase(SLOT_NATURAL[view.dueGroup[0].slot]);
    vibrateConfirmation();
    playConfirmationChime();

    const ids = view.dueGroup.map((dose) => dose.id);
    void confirmAsPatient(ids).catch(() => {
      // Si falla, la cola de sincronización real reintentaría. En la demo
      // alcanza con no romper la pantalla.
    });

    timer.current = window.setTimeout(() => {
      setConfirmedPhrase(null);
      setBusy(false);
      router.refresh();
    }, CONFIRMED_MS);
  };

  const handleSnooze = () => {
    if (busy || view.dueGroup.length === 0) return;
    setBusy(true);
    const ids = view.dueGroup.map((dose) => dose.id);
    void snooze(ids)
      .catch(() => undefined)
      .finally(() => {
        setBusy(false);
        router.refresh();
      });
  };

  return (
    // En el teléfono la pantalla va de borde a borde: es el dispositivo real
    // del producto y cada píxel de ancho es tipografía que se puede agrandar.
    <div className="page-gradient min-h-screen md:px-[28px] md:pb-[48px] md:pt-[32px]">
      <div className="mx-auto max-w-[900px] overflow-hidden bg-white md:rounded-6xl md:shadow-shell">
        <header className="flex flex-wrap items-center justify-between gap-[14px] border-b border-line px-[20px] py-[18px] md:gap-[16px] md:px-[34px] md:py-[26px]">
          <div className="flex items-center gap-[14px]">
            <div
              role="img"
              aria-label={`Foto de ${patientName}`}
              className="ph-stripe-indigo h-[48px] w-[48px] rounded-full"
            />
            <div>
              <div
                className="font-semibold leading-[1.2] text-ink"
                style={{ fontSize: px(20) }}
              >
                {view.greeting}
              </div>
              <div
                className="text-ink-muted"
                style={{ fontSize: px(14) }}
              >
                {view.dateLabel} · {view.timeLabel}
              </div>
            </div>
          </div>
          <div
            className="rounded-sm bg-success-bg px-[16px] py-[10px] font-semibold text-success"
            style={{ fontSize: px(14) }}
          >
            {view.takenCount} de {view.totalCount}{" "}
            {view.totalCount === 1 ? "toma hecha" : "tomas hechas"} hoy
          </div>
        </header>

        <main className="flex flex-col gap-[22px] px-[20px] pb-[28px] pt-[24px] md:gap-[24px] md:px-[34px] md:pb-[34px] md:pt-[30px]">
          {confirmedPhrase ? (
            <ConfirmedState
              patientName={patientName}
              phrase={confirmedPhrase}
              px={px}
            />
          ) : view.dueGroup.length > 0 ? (
            <PendingState
              view={view}
              busy={busy}
              px={px}
              onConfirm={handleConfirm}
              onSnooze={handleSnooze}
            />
          ) : (
            <RestState text={view.restText} px={px} />
          )}

          {view.upcoming.length > 0 ? (
            <section className="flex flex-col gap-[12px]">
              <div
                className="font-semibold text-ink"
                style={{ fontSize: px(19) }}
              >
                Lo que sigue hoy
              </div>
              {view.upcoming.map((dose) => (
                // RF-3.6: lista informativa, sin ninguna acción.
                <div
                  key={dose.id}
                  className="flex flex-wrap items-center gap-[16px] rounded-xl border border-line bg-surface-2 px-[18px] py-[16px] md:gap-[18px] md:px-[22px] md:py-[18px]"
                >
                  <MedThumb
                    size={54}
                    radius={16}
                    alt={`Foto de ${medicationTitle(dose.medication)}`}
                  />
                  <div className="min-w-0 flex-[1_1_120px]">
                    <div
                      className="font-semibold text-ink"
                      style={{ fontSize: px(18) }}
                    >
                      {medicationTitle(dose.medication)}
                    </div>
                    <div
                      className="mt-[2px] text-ink-muted"
                      style={{ fontSize: px(15) }}
                    >
                      {dose.medication.instructions}
                    </div>
                  </div>
                  <div
                    className="ml-auto font-bold text-indigo-primary"
                    style={{ fontSize: px(18) }}
                  >
                    {dose.scheduledTime}
                  </div>
                </div>
              ))}
            </section>
          ) : null}

          {/* RF-3.10 — marca directo, sin confirmación intermedia. */}
          <a
            href={`tel:${view.caregiverPhone}`}
            className="w-full rounded-xl bg-indigo-primary px-[22px] py-[22px] text-center font-semibold text-white shadow-indigo-lg hover:text-white"
            style={{ fontSize: px(20) }}
          >
            Llamar a {view.caregiverName}
          </a>
        </main>
      </div>
    </div>
  );
}

function PendingState({
  view,
  busy,
  px,
  onConfirm,
  onSnooze,
}: {
  view: PatientView;
  busy: boolean;
  px: (n: number) => number;
  onConfirm: () => void;
  onSnooze: () => void;
}) {
  const group = view.dueGroup;
  const first = group[0];
  const many = group.length > 1;

  return (
    <div className="flex flex-col gap-[22px]">
      <div className="relative flex flex-wrap items-center gap-[20px] overflow-hidden rounded-4xl bg-indigo-primary px-[22px] py-[22px] md:gap-[24px] md:px-[28px] md:py-[26px]">
        <div
          aria-hidden
          className="absolute -right-[70px] -top-[80px] h-[230px] w-[230px] rounded-full bg-white/8"
        />

        {/* RF-3.8 — varias dosis de la misma franja se agrupan en una sola
            confirmación, con todas las fotos visibles. */}
        <div className="relative flex flex-none flex-wrap gap-[12px]">
          {group.map((dose) => (
            <MedThumb
              key={dose.id}
              size={many ? 104 : 150}
              radius={20}
              variant="on-indigo"
              label={many ? undefined : "foto del blíster"}
              labelClassName="text-white/90"
              alt={`Foto de ${medicationTitle(dose.medication)}`}
            />
          ))}
        </div>

        <div className="relative min-w-0 flex-[1_1_280px]">
          <div
            className="font-medium text-white/80"
            style={{ fontSize: px(15) }}
          >
            Ahora · {first.scheduledTime} ·{" "}
            {SLOT_LABEL[first.slot].toLowerCase()}
          </div>

          {group.map((dose) => (
            <div key={dose.id} className="mt-[6px]">
              <div
                className="font-bold leading-[1.2] text-white"
                style={{ fontSize: px(many ? 24 : 30) }}
              >
                {medicationTitle(dose.medication)}
              </div>
              <div
                className="mt-[4px] text-white/88"
                style={{ fontSize: px(many ? 16 : 19) }}
              >
                {medicationQuantity(dose.medication) ?? "1 comprimido"}
                {/* Con una sola dosis la indicación va en el chip de abajo;
                    agregarla acá también la repetía en pantalla. */}
                {many && dose.medication.instructions
                  ? ` · ${dose.medication.instructions}`
                  : ""}
              </div>
            </div>
          ))}

          {!many && first.medication.instructions ? (
            <div
              className="mt-[14px] inline-block rounded-sm bg-white/16 px-[18px] py-[11px] font-semibold text-white"
              style={{ fontSize: px(17) }}
            >
              {first.medication.instructions}
            </div>
          ) : null}
        </div>
      </div>

      {/* RF-3.3 — como mínimo un tercio del alto de pantalla.
          RNF-1.2 — área táctil muy por encima del mínimo de 60px. */}
      <button
        type="button"
        onClick={onConfirm}
        disabled={busy}
        className="w-full rounded-2xl bg-success px-[24px] py-[30px] font-bold tracking-[.01em] text-white shadow-success-lg disabled:opacity-70"
        style={{ fontSize: px(26) }}
      >
        YA LA TOMÉ
      </button>

      {view.canSnooze ? (
        <button
          type="button"
          onClick={onSnooze}
          disabled={busy}
          className="w-full rounded-xl border-2 border-[#E1E1F2] bg-white px-[20px] py-[20px] font-semibold text-ink-2 disabled:opacity-70"
          style={{ fontSize: px(18) }}
        >
          Todavía no · avisame en 15 minutos
        </button>
      ) : null}
    </div>
  );
}

function ConfirmedState({
  patientName,
  phrase,
  px,
}: {
  patientName: string;
  phrase: string;
  px: (n: number) => number;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[330px] flex-col justify-center gap-[14px] rounded-4xl bg-success px-[32px] py-[44px]"
    >
      <div
        aria-hidden
        className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-white/22 text-[36px] font-bold text-white"
      >
        ✓
      </div>
      <div
        className="font-bold leading-[1.2] text-white"
        style={{ fontSize: px(32) }}
      >
        Listo, {patientName}.
      </div>
      <div
        className="leading-[1.4] text-white/94"
        style={{ fontSize: px(20) }}
      >
        Ya registré tu pastilla {phrase}.
      </div>
    </div>
  );
}

function RestState({
  text,
  px,
}: {
  text: string;
  px: (n: number) => number;
}) {
  return (
    // RF-3.7 — el estado vacío confirma activamente que todo está bien.
    <div className="rounded-4xl bg-indigo-soft p-[30px]">
      <div
        className="font-bold leading-[1.2] text-ink"
        style={{ fontSize: px(28) }}
      >
        Todo al día
      </div>
      <div
        className="mt-[8px] leading-[1.5] text-ink-2"
        style={{ fontSize: px(19) }}
      >
        {text}
      </div>
    </div>
  );
}
