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

  if (process.env.NODE_ENV !== "production") {
    console.log(
      instance.driver === "sheets"
        ? "[MediControl] Persistiendo en Google Sheets."
        : "[MediControl] Persistiendo en .data/medicontrol.json (Sheets sin configurar).",
    );
  }

  return instance;
}

export type { Store };
