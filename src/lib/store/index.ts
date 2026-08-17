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

/**
 * ¿Estamos en un entorno serverless con el disco de sólo lectura?
 *
 * Vercel, Netlify y compañía sólo dejan escribir en /tmp, así que el driver
 * local no puede existir ahí: fallaría al primer guardado con un error de
 * permisos que no dice nada de la causa real.
 */
function isReadOnlyHosting(): boolean {
  return Boolean(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

let instance: Store | null = null;

export function getStore(): Store {
  if (instance) return instance;

  const config = readSheetsConfig();

  if (!config && isReadOnlyHosting()) {
    // Mejor fallar acá y con el motivo, que dejar que reviente adentro del
    // driver local con un EROFS a mitad de una escritura.
    throw new Error(
      "MediControl está desplegado pero sin conexión a Google Sheets, y en este " +
        "entorno no se puede escribir en disco. Cargá GOOGLE_SHEETS_SPREADSHEET_ID " +
        "y GOOGLE_SERVICE_ACCOUNT_JSON en las variables de entorno del proyecto. " +
        "Al pegar el JSON, no incluyas las comillas simples de los extremos: son " +
        "sintaxis de shell, no parte del valor.",
    );
  }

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
