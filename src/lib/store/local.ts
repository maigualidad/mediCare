import { promises as fs } from "node:fs";
import path from "node:path";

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
  medicationFromRow,
  medicationToRow,
  notificationFromRow,
  notificationToRow,
  profileFromRow,
  profileToRow,
  type TabName,
} from "./schema";

/**
 * Driver de archivo local.
 *
 * Existe para que la demo arranque sin credenciales de Google: `npm run dev`
 * y funciona. Guarda exactamente la misma forma de filas que el driver de
 * Sheets, así que pasar de uno al otro no cambia ni un dato.
 */

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "medicontrol.json");

type Tables = Record<TabName, string[][]>;

function emptyTables(): Tables {
  return {
    profile: [],
    medications: [],
    doses: [],
    notifications: [],
    audit_log: [],
  };
}

/**
 * Serializa las escrituras. Node puede atender dos requests en paralelo y un
 * read-modify-write sin cola se pisa a sí mismo.
 */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work, work);
  queue = result.catch(() => undefined);
  return result;
}

async function readTables(): Promise<Tables> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    return { ...emptyTables(), ...(JSON.parse(raw) as Partial<Tables>) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyTables();
    throw error;
  }
}

async function writeTables(tables: Tables): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  // Escritura atómica: un JSON truncado a la mitad deja la demo sin datos.
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(tables, null, 2), "utf8");
  await fs.rename(tmp, DATA_FILE);
}

async function append(tab: TabName, rows: string[][]): Promise<void> {
  if (rows.length === 0) return;
  await enqueue(async () => {
    const tables = await readTables();
    tables[tab] = [...tables[tab], ...rows];
    await writeTables(tables);
  });
}

async function remove(tab: TabName, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await enqueue(async () => {
    const tables = await readTables();
    const drop = new Set(ids);
    tables[tab] = tables[tab].filter((row) => !drop.has(row[0]));
    await writeTables(tables);
  });
}

async function patch(
  tab: TabName,
  rows: string[][],
  idIndex = 0,
): Promise<void> {
  if (rows.length === 0) return;
  await enqueue(async () => {
    const tables = await readTables();
    const byId = new Map(rows.map((row) => [row[idIndex], row]));
    tables[tab] = tables[tab].map((existing) => {
      const replacement = byId.get(existing[idIndex]);
      return replacement ?? existing;
    });
    await writeTables(tables);
  });
}

export class LocalStore implements Store {
  readonly driver = "local" as const;

  async listProfiles(): Promise<Profile[]> {
    const tables = await readTables();
    return tables.profile.map(profileFromRow);
  }

  async insertProfiles(items: Profile[]): Promise<void> {
    await append("profile", items.map(profileToRow));
  }

  async updateProfiles(items: Profile[]): Promise<void> {
    await patch("profile", items.map(profileToRow));
  }

  async listMedications(): Promise<Medication[]> {
    const tables = await readTables();
    return tables.medications.map(medicationFromRow);
  }

  async insertMedications(items: Medication[]): Promise<void> {
    await append("medications", items.map(medicationToRow));
  }

  async updateMedications(items: Medication[]): Promise<void> {
    await patch("medications", items.map(medicationToRow));
  }

  async deleteMedications(ids: string[]): Promise<void> {
    await remove("medications", ids);
  }

  async listDoses(): Promise<Dose[]> {
    const tables = await readTables();
    return tables.doses.map(doseFromRow);
  }

  async insertDoses(items: Dose[]): Promise<void> {
    await append("doses", items.map(doseToRow));
  }

  async updateDoses(items: Dose[]): Promise<void> {
    await patch("doses", items.map(doseToRow));
  }

  async deleteDoses(ids: string[]): Promise<void> {
    await remove("doses", ids);
  }

  async listNotifications(): Promise<AppNotification[]> {
    const tables = await readTables();
    return tables.notifications.map(notificationFromRow);
  }

  async insertNotifications(items: AppNotification[]): Promise<void> {
    await append("notifications", items.map(notificationToRow));
  }

  async listAudit(): Promise<AuditEntry[]> {
    const tables = await readTables();
    return tables.audit_log.map(auditFromRow);
  }

  async insertAudit(items: AuditEntry[]): Promise<void> {
    await append("audit_log", items.map(auditToRow));
  }
}
