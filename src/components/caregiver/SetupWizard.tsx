"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { claimCaregiverDevice, regenerateCode, saveSetup } from "@/app/actions";
import { patientFirstName } from "@/lib/display";
import type { Profile } from "@/lib/types";

/**
 * Configuración inicial (RF-1.x) — wizard de tres pasos.
 *
 * El alta de datos es íntegramente del lado del cuidador: la persona mayor no
 * crea cuenta, no elige contraseña, no configura horarios y no completa
 * formularios. Sólo ingresa el código una vez. Todo formulario en su
 * dispositivo es un punto de abandono, y esa asimetría es lo que permite que
 * su pantalla tenga una sola acción posible.
 */

const TIMEZONES = [
  { value: "America/Argentina/Buenos_Aires", label: "Buenos Aires (GMT-3)" },
  { value: "America/Argentina/Cordoba", label: "Córdoba (GMT-3)" },
  { value: "America/Argentina/Mendoza", label: "Mendoza (GMT-3)" },
  { value: "America/Montevideo", label: "Montevideo (GMT-3)" },
  { value: "America/Santiago", label: "Santiago de Chile" },
  { value: "America/Sao_Paulo", label: "São Paulo" },
  { value: "Europe/Madrid", label: "Madrid" },
];

const STEPS = [
  "1 · Tus datos",
  "2 · Datos de la persona que cuidás",
  "3 · Código de vinculación",
];

export function SetupWizard({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [step, setStep] = useState(1);
  const [code, setCode] = useState(profile.linkCode);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    caregiverName: profile.caregiverName,
    caregiverEmail: profile.caregiverEmail,
    caregiverPhone: profile.caregiverPhone,
    patientName: profile.patientName,
    patientBirthDate: profile.patientBirthDate,
    patientPhone: profile.patientPhone,
    timezone: profile.timezone,
  });

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const firstName = patientFirstName({ ...profile, ...form });

  // Se guarda al avanzar, no sólo al final: si el cuidador se va a mitad de
  // camino, lo cargado no se pierde.
  const goNext = () =>
    startTransition(async () => {
      await saveSetup(form);
      setStep((current) => Math.min(3, current + 1));
    });

  const goBack = () => {
    if (step === 1) {
      router.push("/?vista=hoy");
      return;
    }
    setStep((current) => current - 1);
  };

  const finish = () =>
    startTransition(async () => {
      await saveSetup(form);
      // Recién acá el dispositivo queda marcado como el del cuidador: hasta
      // que termina la configuración, cerrar y volver a abrir vuelve a
      // preguntar el rol.
      await claimCaregiverDevice();
      router.push("/?vista=tratamientos");
    });

  return (
    <>
      <header>
        <div className="text-[13px] font-medium tracking-[.03em] text-ink-muted">
          Paso {step} de 3
        </div>
        <h1 className="m-0 mt-[6px] text-[26px] font-bold leading-[1.15] tracking-[-.02em] text-ink md:text-[34px]">
          Configuración inicial
        </h1>
      </header>

      <div className="flex flex-wrap gap-[10px]">
        {STEPS.map((label, index) => {
          const number = index + 1;
          const active = number === step;
          const done = number < step;
          return (
            <div
              key={label}
              aria-current={active ? "step" : undefined}
              className="min-w-0 flex-[1_1_180px] rounded-sm px-[16px] py-[12px] text-[13px] font-semibold"
              style={{
                background: active ? "#4C46E8" : done ? "#E4F6EF" : "#F4F4FD",
                color: active ? "#FFFFFF" : done ? "#0F9E7A" : "#9A9EB8",
              }}
            >
              {label}
            </div>
          );
        })}
      </div>

      <section className="flex flex-wrap items-start gap-[22px]">
        <div className="flex min-w-0 flex-[1.35_1_460px] flex-col gap-[18px]">
          {step === 1 ? (
            <Card
              title="Tus datos, como cuidador"
              subtitle="Esta cuenta es la única con contraseña. Es la que recibe los avisos."
            >
              <div className="flex flex-wrap gap-[16px]">
                <Field label="Tu nombre" className="flex-[1_1_240px]">
                  <input
                    value={form.caregiverName}
                    onChange={(e) => set("caregiverName")(e.target.value)}
                    placeholder="Ej. Marcela Vidal"
                    className={inputClass}
                  />
                </Field>
                <Field label="Email" className="flex-[1_1_240px]">
                  <input
                    type="email"
                    value={form.caregiverEmail}
                    onChange={(e) => set("caregiverEmail")(e.target.value)}
                    placeholder="marcela@mail.com"
                    className={inputClass}
                  />
                </Field>
                <Field label="Teléfono para avisos" className="flex-[1_1_240px]">
                  <input
                    value={form.caregiverPhone}
                    onChange={(e) => set("caregiverPhone")(e.target.value)}
                    placeholder="+54 9 11 5555 5555"
                    className={inputClass}
                  />
                </Field>
                <Field label="Contraseña" className="flex-[1_1_240px]">
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className={inputClass}
                  />
                </Field>
              </div>
              {/* La demo no tiene login y una planilla de Google no es lugar
                  para credenciales. El campo está por fidelidad al diseño. */}
              <p className="text-[12.5px] leading-[1.5] text-ink-5">
                En la demo la contraseña no se guarda en ningún lado: no hay
                login, y las credenciales no van a una planilla.
              </p>
            </Card>
          ) : null}

          {step === 2 ? (
            <Card
              title="Datos del paciente"
              subtitle="Los cargás vos. La persona mayor no completa ningún formulario."
            >
              <div className="flex flex-wrap gap-[16px]">
                <Field label="Nombre" className="flex-[1_1_240px]">
                  <input
                    value={form.patientName}
                    onChange={(e) => set("patientName")(e.target.value)}
                    placeholder="Ej. Elena Vidal"
                    className={inputClass}
                  />
                </Field>
                <Field label="Fecha de nacimiento" className="flex-[1_1_180px]">
                  <input
                    type="date"
                    value={form.patientBirthDate}
                    onChange={(e) => set("patientBirthDate")(e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field
                  label="Teléfono (para el SMS de respaldo)"
                  className="flex-[1_1_240px]"
                >
                  <input
                    value={form.patientPhone}
                    onChange={(e) => set("patientPhone")(e.target.value)}
                    placeholder="+54 9 11 4444 4444"
                    className={inputClass}
                  />
                </Field>
                <Field label="Zona horaria" className="flex-[1_1_240px]">
                  <select
                    value={form.timezone}
                    onChange={(e) => set("timezone")(e.target.value)}
                    className={inputClass}
                  >
                    {TIMEZONES.map((zone) => (
                      <option key={zone.value} value={zone.value}>
                        {zone.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="flex items-center gap-[18px] rounded-lg bg-indigo-soft p-[18px]">
                <div
                  role="img"
                  aria-label="Espacio para la foto del paciente"
                  className="ph-stripe-indigo h-[66px] w-[66px] flex-none rounded-full"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] font-semibold text-ink">
                    Foto del paciente (opcional)
                  </div>
                  <div className="mt-[3px] text-[12.5px] text-ink-5">
                    Aparece al vincular el dispositivo: sirve para que se
                    reconozca y confíe en la pantalla.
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
            </Card>
          ) : null}

          {step === 3 ? (
            <Card
              title="Código de vinculación"
              subtitle={`Válido por 24 horas. Es lo único que ${
                firstName || "la persona que cuidás"
              } tiene que ingresar.`}
            >
              <div
                className="flex flex-wrap gap-[12px]"
                role="group"
                aria-label={`Código de vinculación: ${code.split("").join(" ")}`}
              >
                {code.split("").map((digit, index) => (
                  <div
                    key={`${index}-${digit}`}
                    aria-hidden
                    className="flex h-[76px] w-[64px] items-center justify-center rounded-lg bg-indigo-soft text-[34px] font-bold text-indigo-primary"
                  >
                    {digit}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-[12px]">
                <a
                  href={whatsappLink(form.patientPhone, code)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-sm bg-indigo-primary px-[20px] py-[14px] text-[14px] font-semibold text-white hover:text-white"
                >
                  Enviar link por WhatsApp
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(code);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2000);
                  }}
                  className="rounded-sm border border-line-strong bg-white px-[20px] py-[14px] text-[14px] font-medium text-ink-3"
                >
                  {copied ? "Copiado" : "Copiar código"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const next = await regenerateCode();
                      setCode(next.code);
                    })
                  }
                  className="rounded-sm border border-line-strong bg-white px-[20px] py-[14px] text-[14px] font-medium text-ink-3 disabled:opacity-50"
                >
                  Generar uno nuevo
                </button>
              </div>

              <div className="rounded-lg bg-indigo-soft p-[18px] text-[13.5px] leading-[1.6] text-ink-2">
                Cuando ingrese el código, su dispositivo queda vinculado y la
                sesión no vuelve a pedirle nada: solo confirma sus tomas. Vos
                podés desvincularlo cuando quieras.
              </div>
            </Card>
          ) : null}

          <div className="flex flex-wrap gap-[12px]">
            <button
              type="button"
              onClick={goBack}
              disabled={pending}
              className="rounded-md border border-line-strong bg-white px-[22px] py-[15px] text-[14px] font-medium text-ink-3 disabled:opacity-50"
            >
              {step === 1 ? "Volver al panel" : "Atrás"}
            </button>

            {step < 3 ? (
              <button
                type="button"
                onClick={goNext}
                disabled={pending}
                className="rounded-md bg-indigo-primary px-[24px] py-[15px] text-[15px] font-semibold text-white shadow-indigo-lg disabled:opacity-60"
              >
                {pending ? "Guardando…" : "Continuar"}
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                disabled={pending}
                className="rounded-md bg-success px-[24px] py-[15px] text-[15px] font-semibold text-white shadow-success disabled:opacity-60"
              >
                {pending ? "Guardando…" : "Cargar el primer medicamento"}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-[1_1_300px] flex-col gap-[16px]">
          <div className="rounded-3xl bg-indigo-primary p-[26px] text-white">
            <div className="text-[13px] font-medium text-white/75">
              Cómo funciona
            </div>
            <div className="mt-[10px] text-[19px] font-bold leading-[1.35]">
              Vos cargás todo. La persona mayor solo confirma que tomó su
              medicación.
            </div>
            <div className="mt-[12px] text-[14px] leading-[1.6] text-white/88">
              No crea cuenta, no elige contraseña, no configura horarios. Su
              pantalla tiene una sola acción posible.
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-surface-2 p-[22px] text-[13.5px] leading-[1.6] text-ink-3">
            Tiempo estimado de toda la configuración, incluyendo 5 medicamentos:
            menos de 5 minutos.
          </div>
        </div>
      </section>
    </>
  );
}

/** Abre WhatsApp con el mensaje redactado. Enviarlo lo decide el cuidador. */
function whatsappLink(phone: string, code: string): string {
  const digits = phone.replace(/\D/g, "");
  const text = encodeURIComponent(
    `Te instalo MediControl para acordarte los remedios. Abrí este link y poné el código ${code}.`,
  );
  return digits
    ? `https://wa.me/${digits}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

const inputClass =
  "rounded-sm border border-line-strong bg-white px-[16px] py-[14px] text-[15px] text-ink outline-none focus:border-indigo-primary";

function Card({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-[18px] rounded-2xl border border-line bg-surface-2 p-[24px]">
      <div>
        <div className="text-[16px] font-semibold text-ink">{title}</div>
        <div className="mt-[4px] text-[13px] text-ink-muted">{subtitle}</div>
      </div>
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
