/**
 * Diagnóstico de la conexión con Google Sheets.
 *
 *   npm run check:sheets
 *
 * El setup de una service account falla de cuatro maneras distintas y las
 * cuatro devuelven errores que no dicen cuál es. Este script las separa y te
 * dice exactamente qué paso quedó pendiente, sin levantar la app.
 *
 * Es de sólo lectura: no escribe nada en la planilla.
 */

import { JWT } from "google-auth-library";

const API = "https://sheets.googleapis.com/v4/spreadsheets";

const red = (s) => `\x1b[31m${s}\x1b[0m`;
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const yellow = (s) => `\x1b[33m${s}\x1b[0m`;
const dim = (s) => `\x1b[2m${s}\x1b[0m`;

function fail(title, ...lines) {
  console.error(`\n${red("✗")} ${title}\n`);
  for (const line of lines) console.error(`  ${line}`);
  console.error("");
  process.exit(1);
}

function ok(message) {
  console.log(`${green("✓")} ${message}`);
}

// --- 1. Configuración -------------------------------------------------------

const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();

if (!spreadsheetId) {
  fail(
    "No hay planilla configurada.",
    "Falta GOOGLE_SHEETS_SPREADSHEET_ID en .env.local.",
    dim("Es el tramo de la URL entre /d/ y /edit."),
  );
}
ok(`Planilla: ${spreadsheetId}`);

function normalizeKey(key) {
  return key.replace(/\\n/g, "\n").replace(/^["']|["']$/g, "");
}

let clientEmail;
let privateKey;

const inlineJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
if (inlineJson) {
  let parsed;
  try {
    parsed = JSON.parse(inlineJson);
  } catch {
    fail(
      "GOOGLE_SERVICE_ACCOUNT_JSON no es JSON válido.",
      "Tiene que ser el archivo de la service account completo, en una sola",
      "línea y entre comillas simples:",
      dim("GOOGLE_SERVICE_ACCOUNT_JSON='{\"type\":\"service_account\",...}'"),
    );
  }
  clientEmail = parsed.client_email;
  privateKey = parsed.private_key ? normalizeKey(parsed.private_key) : undefined;
} else if (
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
  process.env.GOOGLE_PRIVATE_KEY
) {
  clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL.trim();
  privateKey = normalizeKey(process.env.GOOGLE_PRIVATE_KEY);
}

if (!clientEmail || !privateKey) {
  fail(
    "Faltan las credenciales de la service account.",
    "La app no puede escribir en la planilla sin ellas: compartirla por link",
    "sirve para que la abra una persona, no para que la API acepte escrituras.",
    "",
    "Completá GOOGLE_SERVICE_ACCOUNT_JSON en .env.local.",
    dim("Los pasos están en README.md → Conectar Google Sheets."),
  );
}
ok(`Service account: ${clientEmail}`);

if (!privateKey.includes("BEGIN PRIVATE KEY")) {
  fail(
    "La clave privada parece incompleta.",
    "Tiene que incluir las líneas -----BEGIN PRIVATE KEY----- y END.",
  );
}

// --- 2. Autenticación -------------------------------------------------------

const jwt = new JWT({
  email: clientEmail,
  key: privateKey,
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});

let token;
try {
  ({ token } = await jwt.getAccessToken());
} catch (error) {
  fail(
    "Google rechazó las credenciales.",
    String(error.message ?? error),
    "",
    "Suele ser una clave privada mal copiada, o el reloj del sistema",
    "desfasado (los JWT se rechazan por diferencia horaria).",
  );
}
if (!token) fail("Google no devolvió un token de acceso.");
ok("Autenticación correcta");

// --- 3. Acceso a la planilla ------------------------------------------------

const response = await fetch(
  `${API}/${spreadsheetId}?fields=properties.title,sheets.properties.title`,
  { headers: { Authorization: `Bearer ${token}` } },
);

if (response.status === 403) {
  const body = await response.text();
  const apiDisabled = /SERVICE_DISABLED|has not been used|is disabled/i.test(body);
  if (apiDisabled) {
    fail(
      "La Google Sheets API no está habilitada en el proyecto.",
      "Google Cloud Console → APIs & Services → Library → 'Google Sheets API'",
      "→ Enable. Después esperá un minuto y volvé a correr esto.",
    );
  }
  fail(
    "La planilla no está compartida con la service account.",
    `Compartila con ${yellow(clientEmail)}`,
    "con permiso de Editor.",
    "",
    dim("Es el paso que más se olvida: la service account es un usuario más"),
    dim("de Google, y si no la invitás, no ve la planilla."),
  );
}

if (response.status === 404) {
  fail(
    "No existe una planilla con ese ID.",
    "Revisá GOOGLE_SHEETS_SPREADSHEET_ID: es el tramo entre /d/ y /edit,",
    "no la URL entera.",
  );
}

if (!response.ok) {
  fail(`Google respondió ${response.status}.`, await response.text());
}

const meta = await response.json();
ok(`Acceso de lectura a "${meta.properties?.title ?? "(sin título)"}"`);

// --- 4. Permiso de escritura ------------------------------------------------

const tabs = (meta.sheets ?? []).map((s) => s.properties?.title);
const expected = ["medications", "doses", "audit_log"];
const missing = expected.filter((tab) => !tabs.includes(tab));

console.log(`  ${dim(`Pestañas: ${tabs.join(", ") || "(ninguna)"}`)}`);

// Un GET pasa con permiso de sólo lectura. Escribir sobre una celda vacía
// fuera de rango es la forma más barata de confirmar que además puede editar.
const probe = await fetch(
  `${API}/${spreadsheetId}/values/${encodeURIComponent("A1:A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS&includeValuesInResponse=false`,
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [] }),
  },
);

if (probe.status === 403) {
  fail(
    "La service account puede leer la planilla, pero no escribirla.",
    `Cambiá su permiso a ${yellow("Editor")} desde el botón Compartir.`,
  );
}
ok("Permiso de escritura confirmado");

// --- Resultado --------------------------------------------------------------

console.log(`\n${green("Todo listo.")}`);
if (missing.length > 0) {
  console.log(
    dim(
      `La app va a crear ${missing.join(", ")} con sus encabezados en el primer arranque.`,
    ),
  );
}
console.log(dim("Arrancá con: npm run dev\n"));
