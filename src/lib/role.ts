import "server-only";

import { cookies } from "next/headers";

/**
 * Rol del dispositivo (RF-1.4).
 *
 * Vive en una cookie y no en el store: la planilla es compartida, pero "este
 * teléfono es el de la paciente" es una propiedad del aparato. Además, al ser
 * cookie el servidor ya sabe qué pantalla renderizar y no hay un parpadeo de
 * la pantalla equivocada — que en un teléfono lento y con alguien de 74 años
 * mirando no es un detalle estético.
 */

export type DeviceRole = "patient" | "caregiver";

const COOKIE = "medicontrol_role";
/** RF-1.5 — la sesión de la paciente no expira nunca. */
const ONE_YEAR = 60 * 60 * 24 * 365;

export async function readRole(): Promise<DeviceRole | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  return value === "patient" || value === "caregiver" ? value : null;
}

/**
 * Sólo se puede llamar desde una Server Action o un Route Handler.
 *
 * `persistent` es lo que distingue una elección tentativa de una definitiva.
 * Al elegir "Cuido a alguien" la cookie es de sesión: alcanza para moverse
 * por el panel sin que la app pregunte a cada paso, pero se borra al cerrar
 * el navegador — que es exactamente lo que el diseño promete cuando dice
 * "si te equivocaste, cerrá y volvé a abrir". Se vuelve permanente cuando el
 * flujo termina: la paciente al validar el código, el cuidador al completar
 * la configuración inicial.
 */
export async function writeRole(
  role: DeviceRole,
  persistent = true,
): Promise<void> {
  (await cookies()).set(COOKIE, role, {
    ...(persistent ? { maxAge: ONE_YEAR } : {}),
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
}

export async function clearRole(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
