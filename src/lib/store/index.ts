import "server-only";

import type { Store } from "./driver";
import { LocalStore } from "./local";
import { readSheetsConfig, SheetsStore } from "./sheets";

/**
 * Elige el driver según el entorno.
 *
 * Con `GOOGLE_SHEETS_SPREADSHEET_ID` y credenciales, escribe en la planilla.
 * Sin eso, cae al archivo local para que la demo corra igual mientras el
 * setup de Google no esté listo.
 */

let instance: Store | null = null;

export function getStore(): Store {
  if (instance) return instance;

  const config = readSheetsConfig();
  instance = config ? new SheetsStore(config) : new LocalStore();
  announce(instance.driver);
  return instance;
}

/**
 * Deja claro en la consola dónde está guardando.
 *
 * El caso que importa es el del medio: tener cargado el ID de la planilla
 * pero no las credenciales. Sin este aviso, la app cae al archivo local en
 * silencio y da la impresión de estar escribiendo en Sheets cuando no lo hace
 * — que es exactamente el momento en que uno cree que ya terminó el setup.
 */
function announce(driver: Store["driver"]): void {
  if (driver === "sheets") {
    console.log("[MediControl] Persistiendo en Google Sheets.");
    return;
  }

  if (process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim()) {
    console.warn(
      "[MediControl] ATENCIÓN: hay una planilla configurada, pero faltan las " +
        "credenciales de la service account. Estoy guardando en " +
        ".data/medicontrol.json, NO en Google Sheets. Completá " +
        "GOOGLE_SERVICE_ACCOUNT_JSON en .env.local (ver README).",
    );
    return;
  }

  console.log(
    "[MediControl] Persistiendo en .data/medicontrol.json (Sheets sin configurar).",
  );
}

export type { Store };
