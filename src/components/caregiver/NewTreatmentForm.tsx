"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import { createMedicationAction } from "@/app/actions";
import { PATIENT } from "@/lib/seed";
import { SLOT_LABEL, SLOT_ORDER, SLOT_TIME } from "@/lib/slots";
import { UNITS, type Frequency, type Slot, type Unit } from "@/lib/types";

import { MedThumb } from "../MedThumb";

/**
 * Alta de tratamiento (RF-2.x).
 *
 * Tres bloques —qué medicamento es, cuándo la toma, indicación y stock— con
 * una columna de vista previa que muestra en vivo la tarjeta tal como la va a
 * ver la paciente. El objetivo de tiempo es menos de 5 minutos para los cinco
 * medicamentos (O5), por eso no hay pasos ni navegación intermedia.
 */

const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: "daily", label: "Todos los días" },
  { value: "specific_days", label: "Días específicos" },
  { value: "interval", label: "Cada N días" },
  { value: "prn", label: "Según necesidad" },
];

const WEEKDAYS = [
  { value: 1, label: "Lun" },
  { value: 2, label: "Mar" },
  { value: 3, label: "Mié" },
  { value: 4, label: "Jue" },
  { value: 5, label: "Vie" },
  { value: 6, label: "Sáb" },
  { value: 0, label: "Dom" },
];

export function NewTreatmentForm({ today }: { today: string }) {
  const router = useRouter();

  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [unit, setUnit] = useState<Unit>("mg");
  const [slots, setSlots] = useState<Slot[]>(["morning"]);
  const [frequency, setFrequency] = useState<Frequency>("daily");
  const [weekdays, setWeekdays] = useState<number[]>([1, 3, 5]);
  const [interval, setInterval] = useState("2");
  const [instructions, setInstructions] = useState("");
  const [stockQty, setStockQty] = useState("");

  const [state, formAction, isPending] = useActionState(
    async (_previous: unknown, formData: FormData) =>
      createMedicationAction(formData),
    null,
  );

  useEffect(() => {
    if (state?.ok) router.push("/?vista=hoy");
  }, [state, router]);

  const toggleSlot = (slot: Slot) =>
    setSlots((current) =>
      current.includes(slot)
        ? current.filter((s) => s !== slot)
        : [...current, slot],
    );

  const frequencyConfig =
    frequency === "specific_days"
      ? [...weekdays].sort().join(",")
      : frequency === "interval"
        ? interval
        : "";

  const orderedSlots = SLOT_ORDER.filter((slot) => slots.includes(slot));

  return (
    <form action={formAction} className="flex flex-wrap items-start gap-[22px]">
      {/* Los chips viven en estado de React; el form los envía por acá. */}
      {orderedSlots.map((slot) => (
        <input key={slot} type="hidden" name="slots" value={slot} />
      ))}
      <input type="hidden" name="unit" value={unit} />
      <input type="hidden" name="frequency" value={frequency} />
      <input type="hidden" name="frequencyConfig" value={frequencyConfig} />

      <div className="flex min-w-0 flex-[1.35_1_460px] flex-col gap-[18px]">
        <Block title="1 · Qué medicamento es">
          <div className="flex flex-wrap gap-[16px]">
            <Field label="Nombre" className="flex-[1_1_240px]">
              <input
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Enalapril"
                className={inputClass}
              />
            </Field>
            <Field label="Dosis" className="flex-[0_1_150px]">
              <input
                name="dose"
                value={dose}
                onChange={(e) => setDose(e.target.value)}
                placeholder="10"
                className={inputClass}
              />
            </Field>
          </div>

          <fieldset className="flex flex-col gap-[10px] border-0 p-0">
            <legend className="text-[13px] font-medium text-ink-5">
              Unidad
            </legend>
            <div className="flex flex-wrap gap-[10px]">
              {UNITS.map((option) => (
                <Chip
                  key={option}
                  active={unit === option}
                  onClick={() => setUnit(option)}
                >
                  {option}
                </Chip>
              ))}
            </div>
          </fieldset>

          <div className="flex items-center gap-[18px] rounded-lg bg-indigo-soft p-[18px]">
            <MedThumb
              size={78}
              radius={16}
              variant="indigo"
              label="foto blíster"
              labelClassName="text-[#6E72A0]"
              alt="Espacio para la foto del blíster"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[14.5px] font-semibold text-ink">
                Foto del blíster o de la caja
              </div>
              <div className="mt-[3px] text-[12.5px] text-ink-5">
                {PATIENT.name} reconoce su medicación por la imagen, no por el
                nombre.
              </div>
            </div>
            <button
              type="button"
              disabled
              title="La subida de fotos no está en el alcance de la demo"
              className="whitespace-nowrap rounded-xs bg-indigo-primary px-[16px] py-[11px] text-[13px] font-semibold text-white opacity-45"
            >
              Subir foto
            </button>
          </div>
        </Block>

        <Block title="2 · Cuándo la toma">
          <fieldset className="flex flex-col gap-[10px] border-0 p-0">
            <legend className="text-[13px] font-medium text-ink-5">
              Franjas del día
            </legend>
            <div className="flex flex-wrap gap-[10px]">
              {SLOT_ORDER.map((slot) => (
                <Chip
                  key={slot}
                  active={slots.includes(slot)}
                  onClick={() => toggleSlot(slot)}
                >
                  {SLOT_LABEL[slot]} · {SLOT_TIME[slot]}
                </Chip>
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-[10px] border-0 p-0">
            <legend className="text-[13px] font-medium text-ink-5">
              Frecuencia
            </legend>
            <div className="flex flex-wrap gap-[10px]">
              {FREQUENCIES.map((option) => (
                <Chip
                  key={option.value}
                  active={frequency === option.value}
                  onClick={() => setFrequency(option.value)}
                >
                  {option.label}
                </Chip>
              ))}
            </div>
          </fieldset>

          {frequency === "specific_days" ? (
            <fieldset className="flex flex-col gap-[10px] border-0 p-0">
              <legend className="text-[13px] font-medium text-ink-5">
                Qué días
              </legend>
              <div className="flex flex-wrap gap-[10px]">
                {WEEKDAYS.map((day) => (
                  <Chip
                    key={day.value}
                    active={weekdays.includes(day.value)}
                    onClick={() =>
                      setWeekdays((current) =>
                        current.includes(day.value)
                          ? current.filter((d) => d !== day.value)
                          : [...current, day.value],
                      )
                    }
                  >
                    {day.label}
                  </Chip>
                ))}
              </div>
            </fieldset>
          ) : null}

          {frequency === "interval" ? (
            <Field label="Cada cuántos días" className="flex-[0_1_200px]">
              <input
                type="number"
                min={1}
                value={interval}
                onChange={(e) => setInterval(e.target.value)}
                className={inputClass}
              />
            </Field>
          ) : null}

          <div className="flex flex-wrap gap-[16px]">
            <Field label="Empieza el" className="flex-[1_1_180px]">
              <input
                type="date"
                name="startDate"
                defaultValue={today}
                className={inputClass}
              />
            </Field>
            <Field label="Termina el (opcional)" className="flex-[1_1_180px]">
              <input type="date" name="endDate" className={inputClass} />
            </Field>
          </div>
          <div className="text-[12.5px] text-ink-5">
            Sin fecha de fin, el tratamiento se toma como crónico.
          </div>
        </Block>

        <Block title="3 · Indicación y stock">
          <Field
            label={`Indicación que ve ${PATIENT.name} al momento de la toma`}
          >
            <input
              name="instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Ej. Con el desayuno / No partir"
              className={inputClass}
            />
          </Field>
          <Field label="Cantidad disponible" className="flex-[0_1_200px]">
            <input
              name="stockQty"
              type="number"
              min={0}
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              placeholder="30"
              className={inputClass}
            />
          </Field>
        </Block>
      </div>

      <div className="sticky top-[24px] flex flex-[1_1_320px] flex-col gap-[16px]">
        <div className="rounded-3xl bg-indigo-primary p-[26px] text-white">
          <div className="text-[13px] font-medium text-white/75">
            Así lo va a ver {PATIENT.name}
          </div>
          <div className="mt-[18px] flex items-center gap-[16px] rounded-lg bg-white/12 p-[20px]">
            <MedThumb
              size={66}
              radius={14}
              variant="on-indigo"
              alt="Espacio para la foto del medicamento"
            />
            <div className="min-w-0">
              <div className="text-[19px] font-bold leading-[1.2]">
                {name || "Nombre del medicamento"}
              </div>
              <div className="mt-[4px] text-[14px] text-white/85">
                {dose || "—"} {unit}
              </div>
            </div>
          </div>
          <div className="mt-[16px] text-[14px] leading-[1.6] text-white/90">
            {orderedSlots.length
              ? orderedSlots
                  .map((slot) => `${SLOT_LABEL[slot]} ${SLOT_TIME[slot]}`)
                  .join(" · ")
              : "Sin franja elegida"}
          </div>
          <div className="mt-[6px] text-[14px] text-white/90">
            {FREQUENCIES.find((f) => f.value === frequency)?.label}
          </div>
          <div className="mt-[14px] inline-block rounded-sm bg-white/16 px-[16px] py-[10px] text-[14px]">
            {instructions || "Sin indicación especial"}
          </div>
        </div>

        {/* Mitigación de R1: el cuidador puede cargar mal el tratamiento. */}
        <div className="rounded-2xl bg-amber-bg p-[20px]">
          <div className="text-[14.5px] font-semibold text-ink">
            Revisá contra la receta
          </div>
          <div className="mt-[6px] text-[12.5px] leading-[1.5] text-amber-ink-2">
            MediControl no valida indicaciones médicas. Lo que cargues acá es lo
            que {PATIENT.name} va a ver.
          </div>
        </div>

        {state && !state.ok ? (
          <p
            role="alert"
            className="rounded-lg bg-danger-bg px-[18px] py-[14px] text-[13.5px] font-semibold text-danger"
          >
            {state.error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={isPending}
          className="w-full rounded-lg bg-success px-[18px] py-[18px] text-[15px] font-semibold text-white shadow-success disabled:opacity-60"
        >
          {isPending ? "Guardando…" : "Guardar y activar"}
        </button>
        <Link
          href="/?vista=hoy"
          className="w-full rounded-lg border border-line-strong bg-white px-[16px] py-[16px] text-center text-[14px] font-medium text-ink-3"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}

const inputClass =
  "rounded-sm border border-line-strong bg-white px-[16px] py-[14px] text-[15px] text-ink outline-none focus:border-indigo-primary";

function Block({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-[18px] rounded-2xl border border-line bg-surface-2 p-[24px]">
      <div className="text-[16px] font-semibold text-ink">{title}</div>
      {children}
    </div>
  );
}

function Field({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`flex flex-col gap-[8px] text-[13px] font-medium text-ink-5 ${className}`}
    >
      {label}
      {children}
    </label>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-sm px-[18px] py-[12px] text-[13.5px] ${
        active
          ? "border border-indigo-primary bg-indigo-primary font-semibold text-white"
          : "border border-line-strong bg-white font-medium text-ink-3"
      }`}
    >
      {children}
    </button>
  );
}
