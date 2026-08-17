import { JWT } from "google-auth-library";

import type { AuditEntry, Dose, Medication } from "../types";
import type { Store } from "./driver";
import {
  auditFromRow,
  auditToRow,
  doseFromRow,
  doseToRow,
  HEADERS,
  medicationFromRow,
  medicationToRow,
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
    const { token } = await this.jwt.getAccessToken();
    const response = await fetch(`${API}/${this.config.spreadsheetId}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(explainSheetsError(response.status, body));
    }
    return (await response.json()) as T;
  }

  /**
   * Crea las pestañas y escribe los encabezados si faltan. Se ejecuta una vez
   * por proceso: así la planilla puede empezar completamente vacía.
   */
  private ensureTabs(): Promise<void> {
    this.ready ??= this.bootstrap().catch((error) => {
      this.ready = null; // permitir reintento en el próximo request
      throw error;
    });
    return this.ready;
  }

  private async bootstrap(): Promise<void> {
    const meta = await this.request<{
      sheets?: { properties?: { title?: string } }[];
    }>("?fields=sheets.properties.title");

    const existing = new Set(
      (meta.sheets ?? []).map((s) => s.properties?.title).filter(Boolean),
    );
    const missing = Object.values(TABS).filter((tab) => !existing.has(tab));
    if (missing.length === 0) return;

    await this.request(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: missing.map((title) => ({ addSheet: { properties: { title } } })),
      }),
    });

    await this.request(
      "/values:batchUpdate",
      {
        method: "POST",
        body: JSON.stringify({
          valueInputOption: "RAW",
          data: missing.map((tab) => ({
            range: `'${tab}'!A1`,
            values: [HEADERS[tab]],
          })),
        }),
      },
    );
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

  // --- Store ---------------------------------------------------------------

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

  async listDoses(): Promise<Dose[]> {
    return (await this.readRows("doses")).filter((row) => row[0]).map(doseFromRow);
  }

  async insertDoses(items: Dose[]): Promise<void> {
    await this.appendRows("doses", items.map(doseToRow));
  }

  async updateDoses(items: Dose[]): Promise<void> {
    await this.patchRows("doses", items.map(doseToRow));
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
