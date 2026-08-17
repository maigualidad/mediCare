# MediControl — demo navegable

Demo del MVP descrito en `PRD-MediControl.md`: control de toma de medicamentos
para adultos mayores, con dos interfaces asimétricas —el cuidador configura y
monitorea, la paciente sólo confirma.

Next.js 16 (App Router) + Tailwind v4, con **Google Sheets como base de datos**.

```bash
npm install
npm run dev
```

Arranca en http://localhost:3000 sin ninguna configuración previa: mientras
Sheets no esté configurado guarda en `.data/medicontrol.json`, con exactamente
la misma forma de filas. Cuando cargues las credenciales, el mismo código
escribe en la planilla sin tocar una línea.

| Ruta | Qué es |
|---|---|
| `/` | Panel del cuidador (Hoy · Tratamientos · Stock · Historial) |
| `/paciente` | Pantalla única de Elena, con sus tres estados |

La primera vez que se abre, la demo se siembra sola con el tratamiento de
Elena —los cinco medicamentos del prototipo— y siete días de historial, para
que el gráfico y el centro de alertas tengan contenido real.

---

## Conectar Google Sheets

Son cinco pasos, una vez.

**1. Creá la planilla.** Una hoja de cálculo vacía en Google Sheets. De la URL
copiá el ID: es lo que va entre `/d/` y `/edit`.

```
https://docs.google.com/spreadsheets/d/1AbC...XyZ/edit
                                      └──── esto ────┘
```

No hace falta que crees las pestañas ni los encabezados: la app crea
`medications`, `doses` y `audit_log` con sus columnas en el primer arranque.

**2. Creá un proyecto en Google Cloud.** En
[console.cloud.google.com](https://console.cloud.google.com) → *Select a
project* → *New project*. Cualquier nombre sirve.

**3. Habilitá la Sheets API.** En el mismo proyecto: *APIs & Services* →
*Library* → buscá "Google Sheets API" → *Enable*. Si te salteás este paso, la
app responde con un 403 que explica exactamente esto.

**4. Creá una service account y su clave.** *APIs & Services* → *Credentials* →
*Create credentials* → *Service account*. Una vez creada, entrá a la cuenta →
pestaña *Keys* → *Add key* → *Create new key* → **JSON**. Se descarga un
archivo. Guardalo fuera del repo.

**5. Compartí la planilla con la service account.** Abrí el JSON descargado y
copiá el valor de `client_email` (termina en
`.iam.gserviceaccount.com`). Volvé a la planilla → *Compartir* → pegá ese email
→ permiso **Editor**.

Este paso es el que más se olvida. La service account es un usuario más de
Google: si la planilla no está compartida con ella, no la ve.

**Configuración.** Copiá `.env.example` a `.env.local` y completá:

```bash
cp .env.example .env.local
```

```
GOOGLE_SHEETS_SPREADSHEET_ID=1AbC...XyZ
GOOGLE_SERVICE_ACCOUNT_JSON='{ ...el JSON completo, en una sola línea... }'
```

Reiniciá el server. En la consola vas a ver cuál driver quedó activo:

```
[MediControl] Persistiendo en Google Sheets.
```

Si arrancás con Sheets ya configurado, la planilla se siembra sola. Si venías
usando el driver local, esos datos **no** migran: son dos stores distintos.

---

## Cómo está armado

```
src/
  app/
    page.tsx              Panel del cuidador (server component)
    paciente/page.tsx     Pantalla de la paciente
    actions.ts            Server Actions — toda escritura pasa por acá
  lib/
    types.ts              Modelo de dominio (PRD §8.2)
    service.ts            Negocio: sembrado, materialización, confirmar, stock
    views.ts              Modelos de lectura: adherencia, alertas, barras
    store/
      driver.ts           Contrato que cumplen los dos drivers
      sheets.ts           Google Sheets vía REST + service account
      local.ts            Archivo JSON, para correr sin credenciales
      schema.ts           Tablas, columnas y serialización a filas
  components/             UI, separada por rol
```

Dos decisiones que vale explicar:

**Las credenciales nunca llegan al browser.** El store se toca sólo desde
Server Components y Server Actions. `src/lib/store/index.ts` importa
`server-only`, así que si alguien lo importa desde un componente cliente el
build falla en lugar de filtrar la clave privada.

**`doses` se materializa, no se calcula al vuelo.** Cada dosis programada es
una fila con id propio, generada por adelantado. Es lo que permite que la
confirmación escriba contra un registro que ya existe y que el historial quede
inmune a los cambios posteriores del tratamiento (PRD §8.2). En el producto
real lo hace un job cada 48 horas; acá corre al leer, que a un paciente es
equivalente y no necesita infraestructura.

---

## Qué hace y qué no

**Implementado y funcionando contra la base:**

- Alta de tratamiento con vista previa en vivo (RF-2.1 a RF-2.6)
- Confirmación de dosis por la paciente, idempotente (RF-3.3)
- Agrupación de dosis de la misma franja en una sola confirmación (RF-3.8)
- Posponer 15 minutos, máximo 2 veces por dosis (RF-3.4)
- Corrección manual del cuidador, con audit log (RF-5.3, RNF-3.3)
- Adherencia por medicamento y barras de 7 días (RF-5.4, RF-6.3)
- Stock con descuento automático, días restantes y reposición (RF-7.1 a RF-7.4)
- Centro de alertas armado con datos reales, no una lista fija (RF-6.2)

**Fuera del alcance de la demo:**

| Qué | Por qué |
|---|---|
| Push, SMS y escalamiento (E4) | Es el motor de recordatorios; necesita job queue, Web Push y Twilio |
| Exportación a PDF (RF-8.1) | El botón está a la vista pero desactivado, en vez de simular una exportación que no existe |
| Subida de fotos (RF-2.2) | El espacio de la foto está en su lugar, con el rayado del prototipo |
| Onboarding y vinculación (E1) | La demo es de un solo paciente, sin cuentas |
| Modo offline (RF-3.9) | La confirmación es optimista pero no hay cola de sincronización |

**Tres atajos que conviene tener presentes:**

1. **No hay scheduler.** Las dosis pendientes de días ya cerrados se marcan
   como omitidas al leer. Dentro del día en curso no: dar por omitida una dosis
   de las 14:00 a las 15:01 sin haber mandado ningún recordatorio sería
   mentirle al cuidador.
2. **"Resolver" una alerta es local.** Descarta la tarjeta en esa sesión y no
   se persiste. "Marcar tomada", en cambio, escribe de verdad y hace
   desaparecer la alerta sola.
3. **El sembrado deja siempre una toma pendiente**, la de la última franja que
   ya pasó, para que la pantalla de la paciente tenga algo que mostrar sin
   importar a qué hora abras la demo.

---

## Dos apartados sobre el diseño

**Se agregó `mcg` a las unidades.** RF-2.1 define mg/ml/comprimido/gota, pero
el propio prototipo trae "Levotiroxina 75 mcg" en sus datos. La levotiroxina se
dosifica en microgramos y mostrarla en mg sería un error de tres órdenes de
magnitud, así que el chip existe.

**La barra superior de `/paciente` no es parte del producto.** La pantalla real
no tiene navegación ni configuración (RF-3.1). La vuelta al panel y el control
de escala viven en una barra aparte, fuera del marco, para poder mostrar la
demo. En la PWA instalada no existiría.

---

## Reiniciar la demo

Con el driver local:

```bash
rm -rf .data
```

Con Sheets: borrá las filas de las tres pestañas —dejando los encabezados— y la
próxima carga vuelve a sembrar.

---

## Sobre usar Sheets en producción

Para esta demo Sheets está bien. Para el MVP del PRD, no, y vale dejarlo
escrito:

- No hay permisos por fila, así que RNF-3.2 (el dispositivo de la paciente sólo
  lee su tratamiento y escribe confirmaciones) no se puede cumplir.
- Los datos de salud son categoría sensible bajo la Ley 25.326. Una planilla no
  da cifrado en reposo bajo control propio, y un audit log que cualquiera con
  acceso puede editar no es un audit log.
- No hay transacciones: dos escrituras concurrentes sobre la misma fila se
  pisan. Acá se mitiga serializando las lecturas en un solo proceso, lo que deja
  de alcanzar apenas haya más de una instancia.
- El techo son 10M celdas por planilla y 60 requests por minuto por usuario.
  Suficiente para un piloto de decenas de duplas; no para las 1.000 del criterio
  de aceptación.

El camino natural desde acá es Postgres con Row Level Security. El contrato
`Store` en `src/lib/store/driver.ts` está para eso: un tercer driver y el resto
del código no se entera.
