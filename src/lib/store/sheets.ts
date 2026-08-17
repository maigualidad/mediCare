import { JWT } from "google-auth-library";

import type {
  AppNotification,
  AuditEntry,
  Dose,
  Medication,
  Profile,
} from "../types";
import type { Store } from "./driver";
import {
  auditFromRow,
  auditToRow,
  doseFromRow,
  doseToRow,
  HEADERS,
  medicationFromRow,
  medicationToRow,
  notificationFromRow,
  notificationToRow,
  profileFromRow,
  profileToRow,
  TABS,
  type TabName,
} from "./schema";

/**
 * Driver de Google Sheets.
 *
 * Habla directo contra la API REST v4 con un token de service account. No usa
 * el paquete `googleapis` a propósito: para tres endpoints (values.get,
 * values.append, values.batchUpdate) arrastrar ese árbol de dependencias no
 * se justifica.
 *
 * Corre exclusivamente del lado del servidor. La clave privada nunca sale de
 * los route handlers.
 */

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];
const API = "https://sheets.googleapis.com/v4/spreadsheets";

/**
 * Reintentos ante fallas pasajeras.
 *
 * Sheets limita a 60 requests por minuto por usuario, y cada carga de página
 * gasta dos o tres. Durante una demo, unos clicks rápidos alcanzan para tocar
 * el techo — y un 429 sin reintento deja la pantalla en blanco justo cuando
 * hay alguien mirando.
 */
const MAX_ATTEMPTS = 3;
const BACKOFF_MS = 400;

const TRANSIENT = new Set([403, 429, 500, 502, 503, 504]);

function isTransient(status: number): boolean {
  return TRANSIENT.has(status);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface SheetsConfig {
  spreadsheetId: string;
  clientEmail: string;
  privateKey: string;
}

/**
 * Lee la configuración del entorno. Acepta dos formas:
 * el JSON completo de la service account, o el par email + clave.
 */
export function readSheetsConfig(): SheetsConfig | null {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  if (!spreadsheetId) return null;

  const inlineJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (inlineJson) {
    try {
      const parsed = JSON.parse(inlineJson) as {
        client_email?: string;
        private_key?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        return {
          spreadsheetId,
          clientEmail: parsed.client_email,
          privateKey: normalizeKey(parsed.private_key),
        };
      }
    } catch {
      throw new Error(
        "GOOGLE_SERVICE_ACCOUNT_JSON no es JSON válido. Pegá el archivo de la service account completo, entre comillas simples.",
      );
    }
  }

  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_PRIVATE_KEY;
  if (clientEmail && privateKey) {
    return {
      spreadsheetId,
      clientEmail,
      privateKey: normalizeKey(privateKey),
    };
  }

  return null;
}

/** En .env la clave viaja con \n escapados y a veces entre comillas. */
function normalizeKey(key: string): string {
  return key.replace(/\\n/g, "\n").replace(/^["']|["']$/g, "");
}

function columnLetter(count: number): string {
  let n = count;
  let letters = "";
  while (n > 0) {
    const remainder = (n - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function dataRange(tab: TabName): string {
  return `'${tab}'!A2:${columnLetter(HEADERS[tab].length)}`;
}

export class SheetsStore implements Store {
  readonly driver = "sheets" as const;

  private readonly config: SheetsConfig;
  private readonly jwt: JWT;
  private ready: Promise<void> | null = null;
  /** Borrar filas se pide por id numérico de pestaña, no por nombre. */
  private readonly sheetIds = new Map<TabName, number>();

  constructor(config: SheetsConfig) {
    this.config = config;
    this.jwt = new JWT({
      email: config.clientEmail,
      key: config.privateKey,
      scopes: SCOPES,
    });
  }

  // --- Transporte ----------------------------------------------------------

  private async request<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      if (attempt > 0) await delay(BACKOFF_MS * 2 ** (attempt - 1));

      const { token } = await this.jwt.getAccessToken();
      if (!token) {
        // Sin esta guarda el header sale como "Bearer undefined" y Google
        // responde un 401 que no dice nada sobre la causa real.
        throw new Error(
          "Google no devolvió un token de acceso. Revisá que GOOGLE_PRIVATE_KEY " +
            "esté completa (incluidas las líneas BEGIN/END) y que el reloj del " +
            "sistema esté en hora: los JWT se rechazan si hay mucho desfase.",
        );
      }

      const response = await fetch(`${API}/${this.config.spreadsheetId}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          ...(init.headers ?? {}),
        },
        cache: "no-store",
      });

      if (response.ok) return (await response.json()) as T;

      const body = await response.text();
      lastError = new Error(explainSheetsError(response.status, body));

      // Un 403 justo después de compartir la planilla es propagación de
      // permisos, no un error de configuración: Google tarda hasta un minuto
      // en aplicar el cambio. Se reintenta una vez y si sigue fallando, ahí sí
      // es un problema real y el mensaje lo explica.
      if (!isTransient(response.status)) throw lastError;
    }

    throw lastError ?? new Error("Google Sheets no respondió.");
  }

  /**
   * Deja la planilla en condiciones: las pestañas creadas y con sus
   * encabezados. Se ejecuta una vez por proceso, así puede arrancar de una
   * planilla completamente vacía.
   */
  private ensureTabs(): Promise<void> {
    this.ready ??= this.bootstrap().catch((error) => {
      this.ready = null; // permitir reintento en el próximo request
      throw error;
    });
    return this.ready;
  }

  private async bootstrap(): Promise<void> {
    const tabs = Object.values(TABS);

    const meta = await this.request<{
      sheets?: { properties?: { title?: string; sheetId?: number } }[];
    }>("?fields=sheets.properties(title,sheetId)");

    const remember = (
      sheets: { properties?: { title?: string; sheetId?: number } }[],
    ) => {
      for (const sheet of sheets) {
        const title = sheet.properties?.title as TabName | undefined;
        const sheetId = sheet.properties?.sheetId;
        if (title && typeof sheetId === "number") this.sheetIds.set(title, sheetId);
      }
    };
    remember(meta.sheets ?? []);

    const missing = tabs.filter((tab) => !this.sheetIds.has(tab));

    if (missing.length > 0) {
      const created = await this.request<{
        replies?: { addSheet?: { properties?: { title?: string; sheetId?: number } } }[];
      }>(":batchUpdate", {
        method: "POST",
        body: JSON.stringify({
          requests: missing.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      });
      remember((created.replies ?? []).map((r) => ({ properties: r.addSheet?.properties })));
    }

    await this.ensureHeaders(tabs);
  }

  /**
   * Escribe los encabezados de las pestañas que no los tengan.
   *
   * Se revisan todas, no sólo las recién creadas: una pestaña con datos pero
   * sin encabezados es ilegible para una persona, y la planilla se mira tanto
   * como se consulta por API. Además es idempotente, así que repara una
   * planilla que quedó a medias.
   */
  private async ensureHeaders(tabs: TabName[]): Promise<void> {
    const ranges = tabs
      .map((tab) => `ranges=${encodeURIComponent(`'${tab}'!1:1`)}`)
      .join("&");

    const current = await this.request<{
      valueRanges?: { values?: unknown[][] }[];
    }>(`/values:batchGet?${ranges}&majorDimension=ROWS`);

    const pending = tabs.filter((tab, index) => {
      const row = current.valueRanges?.[index]?.values?.[0] ?? [];
      return row.filter((cell) => String(cell ?? "").trim() !== "").length === 0;
    });

    if (pending.length === 0) return;

    await this.request("/values:batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: pending.map((tab) => ({
          range: `'${tab}'!A1`,
          values: [HEADERS[tab]],
        })),
      }),
    });
  }

  // --- Operaciones sobre filas ---------------------------------------------

  private async readRows(tab: TabName): Promise<string[][]> {
    await this.ensureTabs();
    const encoded = encodeURIComponent(dataRange(tab));
    const result = await this.request<{ values?: unknown[][] }>(
      `/values/${encoded}?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE`,
    );
    // Sheets devuelve números como números y omite las celdas finales vacías.
    return (result.values ?? []).map((row) =>
      row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))),
    );
  }

  private async appendRows(tab: TabName, rows: string[][]): Promise<void> {
    if (rows.length === 0) return;
    await this.ensureTabs();
    const encoded = encodeURIComponent(dataRange(tab));
    await this.request(
      `/values/${encoded}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { method: "POST", body: JSON.stringify({ values: rows }) },
    );
  }

  /**
   * Reescribe filas existentes casando por la columna `id`.
   *
   * Son dos llamadas: una para ubicar los números de fila y otra para
   * escribirlas. Sheets no tiene "update where", así que la posición hay que
   * resolverla del lado del cliente.
   */
  private async patchRows(tab: TabName, rows: string[][]): Promise<void> {
    if (rows.length === 0) return;
    const current = await this.readRows(tab);

    const rowNumberById = new Map<string, number>();
    current.forEach((row, index) => {
      if (row[0]) rowNumberById.set(row[0], index + 2); // +1 header, +1 base 1
    });

    const lastColumn = columnLetter(HEADERS[tab].length);
    const data = rows
      .map((row) => {
        const rowNumber = rowNumberById.get(row[0]);
        if (!rowNumber) return null;
        return {
          range: `'${tab}'!A${rowNumber}:${lastColumn}${rowNumber}`,
          values: [row],
        };
      })
      .filter((entry): entry is { range: string; values: string[][] } => entry !== null);

    if (data.length === 0) return;

    await this.request("/values:batchUpdate", {
      method: "POST",
      body: JSON.stringify({ valueInputOption: "RAW", data }),
    });
  }

  /**
   * Borra filas por `id`.
   *
   * Sheets no borra por contenido: hay que ubicar el número de fila y pedir
   * la baja de esa dimensión. Se ordena de abajo hacia arriba porque cada
   * borrado corre las filas siguientes hacia arriba.
   */
  private async deleteRows(tab: TabName, ids: string[]): Promise<void> {
    if (ids.length === 0) return;

    const current = await this.readRows(tab);
    const wanted = new Set(ids);
    const rowNumbers = current
      .map((row, index) => (wanted.has(row[0]) ? index + 2 : null))
      .filter((n): n is number => n !== null)
      .sort((a, b) => b - a);

    if (rowNumbers.length === 0) return;

    const sheetId = this.sheetIds.get(tab);
    if (sheetId === undefined) {
      throw new Error(
        `No tengo el id interno de la pestaña "${tab}". Reiniciá el servidor para que vuelva a leerlo.`,
      );
    }

    await this.request(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: rowNumbers.map((rowNumber) => ({
          deleteDimension: {
            range: {
              sheetId,
              dimension: "ROWS",
              startIndex: rowNumber - 1,
              endIndex: rowNumber,
            },
          },
        })),
      }),
    });
  }

  // --- Store ---------------------------------------------------------------

  async listProfiles(): Promise<Profile[]> {
    return (await this.readRows("profile"))
      .filter((row) => row[0])
      .map(profileFromRow);
  }

  async insertProfiles(items: Profile[]): Promise<void> {
    await this.appendRows("profile", items.map(profileToRow));
  }

  async updateProfiles(items: Profile[]): Promise<void> {
    await this.patchRows("profile", items.map(profileToRow));
  }

  async listMedications(): Promise<Medication[]> {
    return (await this.readRows("medications"))
      .filter((row) => row[0])
      .map(medicationFromRow);
  }

  async insertMedications(items: Medication[]): Promise<void> {
    await this.appendRows("medications", items.map(medicationToRow));
  }

  async updateMedications(items: Medication[]): Promise<void> {
    await this.patchRows("medications", items.map(medicationToRow));
  }

  async deleteMedications(ids: string[]): Promise<void> {
    await this.deleteRows("medications", ids);
  }

  async listDoses(): Promise<Dose[]> {
    return (await this.readRows("doses")).filter((row) => row[0]).map(doseFromRow);
  }

  async insertDoses(items: Dose[]): Promise<void> {
    await this.appendRows("doses", items.map(doseToRow));
  }

  async updateDoses(items: Dose[]): Promise<void> {
    await this.patchRows("doses", items.map(doseToRow));
  }

  async deleteDoses(ids: string[]): Promise<void> {
    await this.deleteRows("doses", ids);
  }

  async listNotifications(): Promise<AppNotification[]> {
    return (await this.readRows("notifications"))
      .filter((row) => row[0])
      .map(notificationFromRow);
  }

  async insertNotifications(items: AppNotification[]): Promise<void> {
    await this.appendRows("notifications", items.map(notificationToRow));
  }

  async listAudit(): Promise<AuditEntry[]> {
    return (await this.readRows("audit_log"))
      .filter((row) => row[0])
      .map(auditFromRow);
  }

  async insertAudit(items: AuditEntry[]): Promise<void> {
    await this.appendRows("audit_log", items.map(auditToRow));
  }
}

/** Los errores de Sheets son crípticos; los dos frecuentes valen traducirlos. */
function explainSheetsError(status: number, body: string): string {
  if (status === 403) {
    return `Google Sheets rechazó el acceso (403). Lo más probable: la planilla no está compartida con el email de la service account, o la Sheets API no está habilitada en el proyecto de Google Cloud. Respuesta: ${body}`;
  }
  if (status === 404) {
    return `Google Sheets no encontró la planilla (404). Revisá GOOGLE_SHEETS_SPREADSHEET_ID: es el tramo de la URL entre /d/ y /edit. Respuesta: ${body}`;
  }
  return `Google Sheets respondió ${status}: ${body}`;
}
