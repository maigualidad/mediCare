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
| `/bienvenida` | Elección de rol e ingreso del código de vinculación |
| `/` | Panel del cuidador (Hoy · Tratamientos · Stock · Historial) |
| `/?vista=configuracion` | Configuración inicial, el wizard de 3 pasos |
| `/paciente` | Pantalla única de la paciente, con sus tres estados |

Abrir la app en `/` lleva a `/bienvenida` mientras el dispositivo no tenga rol.
Una vez vinculado como paciente, `/` redirige siempre a `/paciente`: su
teléfono no debe poder llegar al panel (RF-3.1, RNF-3.2).

La primera vez que se abre, la demo se siembra sola con la dupla del PRD
—Marcela y Elena—, los cinco medicamentos del prototipo y siete días de
historial, para que el gráfico y el centro de alertas tengan contenido real.

Los nombres no están hardcodeados: salen de la tabla `profile` y se editan
desde la configuración inicial. Si cambiás "Elena Vidal" por otro nombre, el
saludo de la pantalla del paciente, los textos del panel, las alertas y el
botón "Llamar a…" cambian con él.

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

**5. Cargá el archivo con un comando.** En vez de editar `.env.local` a mano
—el JSON tiene que ir en una sola línea y con las comillas justas— pasale la
ruta del archivo que descargaste:

```bash
npm run setup:sheets -- ~/Downloads/tu-archivo.json
```

Deja `.env.local` armado y te imprime el email de la service account, que es
lo que necesitás para el paso siguiente. La clave privada no se imprime nunca
y no sale de tu máquina.

**6. Compartí la planilla con ese email.** Planilla → *Compartir* → pegá el
email que te imprimió el comando (termina en `.iam.gserviceaccount.com`) →
permiso **Editor** → Enviar.

Este paso es el que más se olvida. La service account es un usuario más de
Google: si la planilla no está compartida con ella, no la ve.

**Verificá antes de arrancar.** El setup falla de cuatro maneras y las cuatro
dan errores crípticos, así que hay un diagnóstico que las separa:

```bash
npm run check:sheets
```

Es de sólo lectura sobre la planilla. Te dice exactamente cuál de los pasos
quedó pendiente: API sin habilitar, planilla no compartida, ID equivocado,
clave mal copiada o permiso de lectura sin escritura.

Reiniciá el server. En la consola vas a ver cuál driver quedó activo:

```
[MediControl] Persistiendo en Google Sheets.
```

Si en cambio leés `ATENCIÓN: hay una planilla configurada, pero faltan las
credenciales`, la app está guardando en el archivo local y la planilla no se
está tocando.

Si arrancás con Sheets ya configurado, la planilla se siembra sola. Si venías
usando el driver local, esos datos **no** migran: son dos stores distintos.

---

## En teléfono

El uso principal es móvil, así que las dos interfaces están hechas para eso
antes que para el escritorio.

**Panel del cuidador.** La columna lateral de 264px sólo existe a partir de
768px. Abajo de ese ancho hay una cabecera compacta —quién es el paciente, más
los accesos a configuración y a su pantalla— y una **barra de navegación
inferior fija** con las cuatro secciones, cada una con su etiqueta escrita.
Nada de ☰: es el patrón donde llega el pulgar y no obliga a interpretar un
ícono. El shell va de borde a borde; el marco redondeado y el fondo lavanda
alrededor sólo aparecen cuando sobra ancho.

Las filas que en escritorio alinean hora, estado y acción a la derecha, en
teléfono bajan a una segunda línea que arranca en el margen izquierdo. El
gráfico de 7 días entra completo a 375px apilando el día y el número; no hay
scroll horizontal en ninguna vista.

**Pantalla del paciente.** También de borde a borde, que es donde más se nota:
cada píxel de ancho es tipografía que se puede agrandar. A 375px el botón
"YA LA TOMÉ" mide 335×114px, muy por encima del mínimo de RNF-1.2, y la escala
al 140% no rompe el layout.

**Instalable.** Hay un manifest en `src/app/manifest.ts` con `start_url` en
`/paciente`: quien lo instala en su teléfono es la paciente y tiene que abrir
siempre en el mismo lugar (RF-3.1). Se instala desde el link que manda el
cuidador, sin pasar por la app store — que es un punto de abandono real en este
grupo (PRD §8.1).

Que sea instalable no la hace offline: la confirmación sin conexión (RF-3.9)
necesita un service worker con cola de sincronización, y eso sigue fuera del
alcance.

## Desplegar

En Vercel hay que cargar dos variables de entorno en el proyecto:

```
GOOGLE_SHEETS_SPREADSHEET_ID   el tramo de la URL entre /d/ y /edit
GOOGLE_SERVICE_ACCOUNT_JSON    el JSON de la service account, en una línea
```

Al pegar el JSON, **sacá las comillas simples de los extremos**. En
`.env.local` son sintaxis de shell, no parte del valor; si quedan, el JSON no
parsea.

Sin esas variables la app no arranca en el server, y falla diciendo por qué:
el driver local necesita escribir en disco y en un entorno serverless el disco
es de sólo lectura. En tu máquina, en cambio, sigue cayendo al archivo local
sin problema.

Si el repositorio no aparece en el importador de Vercel, es scoping de su app
de GitHub: hay que estar en el scope personal —no en el del trabajo— y tener
la app instalada en la cuenta **dueña** del repositorio. Ser colaborador no
alcanza. Alternativa sin conectar Git: `npx vercel` desde la carpeta.

## Cómo está armado

```
src/
  app/
    page.tsx              Panel del cuidador (server component)
    paciente/page.tsx     Pantalla de la paciente
    actions.ts            Server Actions — toda escritura pasa por acá
  lib/
    types.ts              Modelo de dominio (PRD §8.2) + la dupla en `profile`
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

**Las fallas pasajeras se reintentan.** Sheets limita a 60 requests por minuto
por usuario y cada carga de página gasta dos o tres; unos clicks rápidos
durante una demo alcanzan para tocar el techo. Los 429, los 5xx y los 403
—típicos de la propagación de permisos justo después de compartir la planilla—
se reintentan tres veces con backoff. Un error de configuración real igual
falla, sólo que un segundo más tarde, y con el mensaje que explica la causa.

**El escalamiento existe; lo que falta es el reloj.** Los cuatro pasos de E4
están implementados con sus tiempos, sus textos y su registro en la pestaña
`notifications`. Lo único que no hay es el job que corra cada minuto y los
dispare solo — el componente que el PRD marca como crítico (RNF-4.2), y que no
se puede fingir: o corre de fondo, o no existe. Mientras tanto los dispara el
cuidador desde el simulador de la vista Hoy, marcado como herramienta de demo.

La columna `simulated` de `notifications` deja explícito que los avisos se
registran pero no se envían. Cuando haya Web Push y Twilio, la misma tabla
sirve sin cambios.

**El rol es del dispositivo, no de la planilla.** "Este teléfono es el de la
paciente" es una propiedad del aparato, así que vive en una cookie
(`medicontrol_role`) y no en el store, que es compartido. Al ser cookie el
servidor ya sabe qué pantalla renderizar y no hay un parpadeo de la pantalla
equivocada — que en un teléfono lento y con alguien de 74 años mirando no es
un detalle estético.

El rol se graba recién cuando el flujo **termina**: la paciente al validar el
código, el cuidador al completar la configuración inicial. Antes de eso, la
pregunta vuelve a aparecer al abrir la app, que es lo que permite corregir una
elección equivocada cerrando y volviendo a abrir. Para volver a mostrar el
flujo hay un "Volver al inicio" en la barra de demo de `/paciente`.

**El código se valida en el servidor.** Mandarlo al navegador para compararlo
ahí lo dejaría a la vista de cualquiera que abra el código fuente de la
página. La acción devuelve sólo si estuvo bien, mal o vencido.

**Editar un tratamiento no reescribe el pasado.** Al guardar cambios se borran
las dosis **pendientes de hoy** y se vuelven a crear desde la definición nueva;
las que la paciente ya confirmó quedan intactas, igual que todos los días
anteriores (PRD §10). Pausar hace lo mismo pero sin recrear: la toma
desaparece de la pantalla de la paciente y el historial queda entero. Eliminar
sí se lleva el historial del medicamento, y por eso el botón dice cuántas
dosis se pierden antes de pedir confirmación.

**`doses` se materializa, no se calcula al vuelo.** Cada dosis programada es
una fila con id propio, generada por adelantado. Es lo que permite que la
confirmación escriba contra un registro que ya existe y que el historial quede
inmune a los cambios posteriores del tratamiento (PRD §8.2). En el producto
real lo hace un job cada 48 horas; acá corre al leer, que a un paciente es
equivalente y no necesita infraestructura.

---

## Qué hace y qué no

**Implementado y funcionando contra la base:**

- Elección de rol y vinculación del dispositivo con el código (RF-1.4)
- Configuración inicial en 3 pasos, con código de vinculación (RF-1.2, RF-1.3)
- Alta de tratamiento con vista previa en vivo (RF-2.1 a RF-2.6)
- Editar, pausar y eliminar un tratamiento (RF-2.7)
- Escalamiento completo: aviso → segundo aviso + SMS → cuidador → omitida (E4)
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
| Envío real de push y SMS (E4) | La lógica del escalamiento está entera y registrada; lo que falta es el job que corra cada minuto, las claves Web Push y la cuenta de Twilio |
| Exportación a PDF (RF-8.1) | El botón está a la vista pero desactivado, en vez de simular una exportación que no existe |
| Subida de fotos (RF-2.2) | El espacio de la foto está en su lugar, con el rayado del prototipo |
| Cuentas y login (RF-1.1) | El campo de contraseña existe por fidelidad al diseño, pero no se envía ni se guarda |
| Segundo cuidador (RF-1.6) y desvincular dispositivo (RF-1.7) | La demo modela una sola dupla |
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

## Tres apartados sobre el diseño

**La contraseña del paso 1 no se guarda.** El campo está en pantalla porque
está en el diseño, pero el valor no sale del navegador. Escribir credenciales
en una planilla de Google —en claro, en un documento compartido por link— no
es algo que se arregle después. La demo no tiene login, así que tampoco hace
falta.

**La zona horaria se guarda pero todavía no se usa para calcular.** El campo
es un `select` de zonas IANA en lugar del texto libre del prototipo, para que
el dato sea válido. Pero toda la aritmética de dosis sigue corriendo sobre
`America/Argentina/Buenos_Aires`, fijo en `src/lib/dates.ts`. Hacerla dinámica
significa pasar la zona por unos quince lugares y no cambia nada en una demo
de un paciente en Argentina; el dato queda listo para cuando importe.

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
