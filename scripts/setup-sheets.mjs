/**
 * Deja configurado .env.local a partir del JSON que descargaste de Google.
 *
 *   npm run setup:sheets -- ~/Downloads/tu-archivo.json [ID_DE_LA_PLANILLA]
 *
 * Copia el contenido del archivo al lugar y con el formato que la app espera,
 * y te dice con qué email tenés que compartir la planilla.
 *
 * La clave privada nunca se imprime en pantalla ni sale de tu máquina, y el
 * ID de la planilla no vive acá: se toma del .env.local que ya exista o del
 * segundo argumento. Dejarlo escrito en el script lo publicaría junto con el
 * repositorio, y una planilla compartida por link queda expuesta con sólo
 * conocer su ID.
 */

import { existsSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { resolve } from "node:path";

const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const dim = (s) => `\x1b[2m${s}\x1b[0m`;

const ENV_PATH = resolve(process.cwd(), ".env.local");

function fail(...lines) {
  console.error(`\n${red("✗")} ${lines[0]}\n`);
  for (const line of lines.slice(1)) console.error(`  ${line}`);
  console.error("");
  process.exit(1);
}

// --- Archivo de credenciales ------------------------------------------------

const input = process.argv[2];

if (!input) {
  fail(
    "Falta decirme dónde está el archivo que descargaste.",
    "",
    bold("npm run setup:sheets -- ~/Downloads/nombre-del-archivo.json"),
    "",
    dim("Tip: escribí el comando hasta el espacio, y después arrastrá el"),
    dim("archivo desde Finder a la terminal. Pega la ruta solo."),
  );
}

const path = resolve(input.replace(/^~/, process.env.HOME ?? "~"));

if (!existsSync(path)) {
  fail(`No encuentro el archivo: ${path}`, "Revisá la ruta.");
}

let credentials;
try {
  credentials = JSON.parse(readFileSync(path, "utf8"));
} catch {
  fail(
    "Ese archivo no es un JSON válido.",
    "Tiene que ser el que descarga Google al crear la clave de la service",
    "account. Termina en .json y pesa un par de KB.",
  );
}

if (credentials.type !== "service_account") {
  fail(
    "Ese JSON no es de una service account.",
    `Dice type: "${credentials.type ?? "(nada)"}" y debería decir "service_account".`,
    "",
    "Si descargaste un archivo de 'OAuth client ID', ese no sirve: hace falta",
    "el de Service accounts → Keys → Add key → JSON.",
  );
}

if (!credentials.client_email || !credentials.private_key) {
  fail("Al JSON le faltan client_email o private_key. Descargalo de nuevo.");
}

// --- Escritura de .env.local ------------------------------------------------

// El ID sale del segundo argumento o del .env.local que ya exista.
let spreadsheetId = process.argv[3]?.trim() ?? "";

if (existsSync(ENV_PATH)) {
  const previous = readFileSync(ENV_PATH, "utf8");
  const match = previous.match(/^GOOGLE_SHEETS_SPREADSHEET_ID=(.+)$/m);
  if (!spreadsheetId && match?.[1]?.trim()) spreadsheetId = match[1].trim();

  copyFileSync(ENV_PATH, `${ENV_PATH}.bak`);
  console.log(dim(`  (guardé el .env.local anterior como .env.local.bak)`));
}

if (!spreadsheetId) {
  fail(
    "Falta el ID de la planilla.",
    "No lo encontré en .env.local, así que pasámelo como segundo argumento:",
    "",
    bold("npm run setup:sheets -- ~/Downloads/archivo.json ID_DE_LA_PLANILLA"),
    "",
    dim("El ID es el tramo de la URL entre /d/ y /edit."),
  );
}

const contents = `# Generado por: npm run setup:sheets
# La clave privada vive acá. Este archivo está en .gitignore — no lo subas.

GOOGLE_SHEETS_SPREADSHEET_ID=${spreadsheetId}

GOOGLE_SERVICE_ACCOUNT_JSON='${JSON.stringify(credentials)}'
`;

writeFileSync(ENV_PATH, contents, { mode: 0o600 });

// --- Qué sigue --------------------------------------------------------------

console.log(`\n${green("✓")} .env.local configurado.\n`);
console.log(`${bold("Te falta un paso más, y es el que se olvida siempre:")}\n`);
console.log(`  1. Abrí la planilla:`);
console.log(
  dim(`     https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`),
);
console.log(`  2. Botón ${bold("Compartir")}, arriba a la derecha.`);
console.log(`  3. Pegá este email:\n`);
console.log(`     ${bold(green(credentials.client_email))}\n`);
console.log(`  4. Elegí ${bold("Editor")} y dale a Enviar.\n`);
console.log(`Después verificá que quedó todo bien:\n`);
console.log(`  ${bold("npm run check:sheets")}\n`);
