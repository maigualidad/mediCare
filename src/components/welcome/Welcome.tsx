"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { chooseCaregiverRole, linkDevice } from "@/app/actions";

/**
 * Primera pantalla de la aplicación (RF-1.4, PRD §16.5).
 *
 * Dos decisiones del diseño que conviene no perder al implementar:
 *
 *  - La opción de la paciente es la visualmente dominante. Es el rol con
 *    menor tolerancia a la fricción, y en su teléfono es la única elección
 *    correcta posible.
 *  - El copy nombra la tarea, no el rol: "cuidador" y "paciente" son
 *    categorías del sistema, no palabras con las que la gente se identifica.
 */

const CODE_LENGTH = 6;

export function Welcome() {
  const [step, setStep] = useState<"role" | "code">("role");

  return step === "role" ? (
    <RoleChoice onPatient={() => setStep("code")} />
  ) : (
    <CodeEntry onBack={() => setStep("role")} />
  );
}

function RoleChoice({ onPatient }: { onPatient: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="mx-auto flex max-w-[900px] flex-col gap-[26px] bg-white px-[24px] py-[36px] md:gap-[30px] md:rounded-6xl md:px-[40px] md:pb-[40px] md:pt-[44px] md:shadow-shell">
      <div className="flex items-center gap-[12px]">
        <div className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-xs bg-indigo-primary text-[18px] font-bold text-white">
          M
        </div>
        <div className="text-[17px] font-semibold text-ink">MediControl</div>
      </div>

      <div>
        <h1 className="m-0 text-[27px] font-bold leading-[1.2] tracking-[-.02em] text-ink md:text-[32px]">
          ¿Quién sos?
        </h1>
        <p className="m-0 mt-[10px] max-w-[520px] text-[15px] leading-[1.6] text-ink-3 md:text-[16px]">
          Elegí una sola vez. Después la aplicación abre siempre donde
          corresponde y no vuelve a preguntar.
        </p>
      </div>

      <div className="flex flex-wrap gap-[18px]">
        {/* Dominante a propósito: es el rol que no puede dudar. */}
        <button
          type="button"
          disabled={pending}
          onClick={onPatient}
          className="flex flex-[1_1_300px] flex-col gap-[10px] rounded-4xl bg-indigo-primary p-[26px] text-left text-white shadow-[0_16px_36px_rgba(76,70,232,.26)] md:p-[30px]"
        >
          <span className="text-[24px] font-bold leading-[1.25] md:text-[26px]">
            Tomo mi medicación
          </span>
          <span className="text-[16px] leading-[1.5] text-white/88 md:text-[17px]">
            Tengo un código de 6 números que me pasó un familiar.
          </span>
        </button>

        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await chooseCaregiverRole();
              router.push("/?vista=configuracion");
            })
          }
          className="flex flex-[1_1_300px] flex-col gap-[10px] rounded-4xl border border-line-strong bg-surface-2 p-[26px] text-left text-ink disabled:opacity-60 md:p-[30px]"
        >
          <span className="text-[21px] font-bold leading-[1.25] md:text-[22px]">
            Cuido a alguien
          </span>
          <span className="text-[15px] leading-[1.55] text-ink-3">
            Configuro los tratamientos y controlo que se cumplan.
          </span>
        </button>
      </div>

      <div className="text-[13.5px] leading-[1.6] text-ink-muted">
        Si te equivocaste, cerrá y volvé a abrir: la pregunta aparece de nuevo
        hasta que quede vinculado el dispositivo.
      </div>
    </div>
  );
}

function CodeEntry({ onBack }: { onBack: () => void }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  /** Evita mandar dos veces el mismo código si el efecto se vuelve a correr. */
  const submitted = useRef<string | null>(null);

  /**
   * El envío va en un efecto y no dentro del `setCode`: meter un efecto
   * secundario en un updater de estado hace que React lo dispare dos veces
   * en desarrollo, y el código terminaba validándose por duplicado.
   */
  useEffect(() => {
    if (code.length !== CODE_LENGTH) return;
    if (submitted.current === code) return;
    submitted.current = code;

    // El pequeño retardo deja ver el último dígito antes de avanzar.
    const timer = window.setTimeout(() => {
      startTransition(async () => {
        const result = await linkDevice(code);
        if (result.ok) {
          router.replace("/paciente");
          return;
        }
        // RNF-1.8 — lenguaje natural, nunca jerga de sistema.
        setError(
          result.reason === "expired"
            ? "Ese código ya venció. Pedile a tu familiar que te mande uno nuevo."
            : "Ese código no es. Fijate el mensaje que te mandaron y probá de nuevo.",
        );
        setCode("");
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [code, router]);

  const press = (key: string) => {
    if (pending) return;
    setError(null);

    if (key === "←") {
      setCode((current) => current.slice(0, -1));
      return;
    }
    setCode((current) => (current + key).slice(0, CODE_LENGTH));
  };

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-[22px] bg-white px-[20px] py-[32px] md:gap-[26px] md:rounded-6xl md:px-[36px] md:pb-[36px] md:pt-[40px] md:shadow-shell">
      <div>
        <h1 className="m-0 text-[26px] font-bold leading-[1.2] tracking-[-.02em] text-ink-patient md:text-[30px]">
          Ingresá tu código
        </h1>
        <p className="m-0 mt-[10px] text-[18px] leading-[1.5] text-ink-2 md:text-[19px]">
          Son los 6 números que te pasó tu familiar.
        </p>
      </div>

      <div
        className="flex justify-between gap-[6px] md:gap-[10px]"
        role="img"
        aria-label={
          code.length === 0
            ? "Todavía no ingresaste ningún número"
            : `Llevás ${code.length} de ${CODE_LENGTH} números`
        }
      >
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <div
            key={index}
            className="flex h-[76px] flex-1 items-center justify-center rounded-xl text-[32px] font-bold text-ink md:h-[88px] md:max-w-[74px] md:text-[38px]"
            style={{
              background: code[index] ? "#F1F1FE" : "#F7F7FC",
              border: `2px solid ${code.length === index ? "#4C46E8" : "transparent"}`,
            }}
          >
            {code[index] ?? ""}
          </div>
        ))}
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-danger-bg px-[20px] py-[16px] text-[17px] font-semibold leading-[1.45] text-danger"
        >
          {error}
        </p>
      ) : null}

      {/*
        Teclado propio y no un <input type="number">: evita el teclado del
        sistema, sus autocompletados y el zoom al enfocar, que en un teléfono
        desplaza la pantalla y desorienta.
      */}
      <div className="grid grid-cols-3 gap-[10px] md:gap-[12px]">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "←"].map(
          (key, index) =>
            key === "" ? (
              <div key={`gap-${index}`} aria-hidden />
            ) : (
              <button
                key={key}
                type="button"
                disabled={pending}
                onClick={() => press(key)}
                aria-label={key === "←" ? "Borrar el último número" : key}
                className="h-[68px] rounded-xl border-2 border-line-strong bg-white text-[26px] font-semibold text-ink disabled:opacity-60 md:h-[76px] md:text-[28px]"
              >
                {key}
              </button>
            ),
        )}
      </div>

      <button
        type="button"
        onClick={onBack}
        disabled={pending}
        className="self-start rounded-lg border-2 border-[#E1E1F2] bg-white px-[22px] py-[16px] text-[16px] font-semibold text-ink-2 disabled:opacity-60"
      >
        Volver
      </button>
    </div>
  );
}
