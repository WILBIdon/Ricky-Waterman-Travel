# Copias de seguridad — qué hay, dónde y cómo recuperarlo

Resumen: **tus textos y las fotos que cambias desde el panel se copian solos cada pocas horas**, y puedes bajar una copia completa a tu ordenador cuando quieras desde `/admin` → pestaña **Respaldo**.

## Qué está a salvo y dónde

| Qué | Dónde vive | Cómo está protegido |
|---|---|---|
| Código de la web, diseño, fotos originales | GitHub (rama `main`) | Todo el historial. Para recuperarlo: `git clone`. |
| Textos en español, alemán e inglés | Supabase (tabla `contenido`) **y** `data/contenido.json` en GitHub (versión de la última actualización) | Copia automática + descarga manual. |
| Fotos que cambiaste desde el panel | Supabase (almacén `medios` y tabla `medios`) | Copia automática + descarga manual. |
| Claves y contraseñas | Railway (variables) y Supabase | **No van en ninguna copia, a propósito.** Guárdalas en tu gestor de contraseñas. |
| Tu usuario del panel | Supabase → Authentication | No va en la copia. Si se perdiera, se crea otro y se pone su email en `ADMIN_EMAILS`. |

## La copia automática

- El servidor mira cada **6 horas**. Si algo cambió (un texto o una foto) guarda un `.zip` en el almacén **privado** `respaldos` de Supabase. Si no cambió nada, no guarda otro (no se llena el espacio).
- Se conservan las **últimas 30**; las más viejas se borran solas.
- El almacén se crea **privado**. Antes de cada copia el servidor comprueba que siga siéndolo: si alguien lo pusiera público, **se niega a subir** y el panel te lo avisa en rojo (una copia pública regalaría tus textos y fotos a quien tenga la dirección).
- En el panel, pestaña **Respaldo**, ves cuántas copias hay y la fecha de la última, y puedes pulsar **Crear una copia ahora**.
- Se apaga con la variable `RESPALDO_AUTOMATICO=no` en Railway (no hace falta).

> Una copia dentro de Supabase te protege de un error tuyo (borrar un texto) pero **no** si pierdes todo el proyecto de Supabase. Por eso existe la descarga a tu ordenador: hazla de vez en cuando (por ejemplo una vez al mes, o antes de un cambio grande) y guárdala en tu disco o en Drive.

## Descargar una copia completa (a tu ordenador)

`/admin` → **Respaldo** → **Descargar copia completa**. Se baja un `.zip` hecho en ese momento. No se guarda en la nube.

Dentro del zip:

| Archivo | Para qué |
|---|---|
| `LEEME.txt` | Explica el contenido y cómo restaurar. |
| `contenido.csv` | Todos los textos en los 3 idiomas. Se abre con Excel o Google Sheets. |
| `contenido.json` | Lo mismo, en el formato que usa el programa para restaurar. |
| `medios.json` y `fotos/` | Qué fotos cambiaste y las propias fotos. |
| `manifest.json` | Lista de archivos con su huella SHA-256: sirve para detectar un zip dañado o manipulado. |
| `entorno.txt` | Solo los **nombres** de las variables configuradas (nunca sus valores). |

## Código para el botón de respaldo (opcional, recomendado)

Si defines la variable **`RESPALDO_CLAVE`** en Railway, «Crear una copia ahora» y «Descargar copia completa» piden ese código además de entrar al panel. En la pestaña Respaldo aparece un campo «Código»; se escribe una vez y se olvida al salir o cerrar la pestaña (no se guarda en el navegador).

- **El código NO va en el repositorio** (es público): solo existe como variable en Railway. Para activarlo: Railway → Variables → `RESPALDO_CLAVE` = el código que elijas → el servicio se reinicia solo.
- Tras **5 códigos incorrectos en 15 minutos** se bloquean todos los intentos (aunque luego se escriba el bueno) hasta que pase la ventana. Para cambiarlo, cambia la variable.
- Sin la variable, el panel avisa de que cualquiera que entre puede descargar la copia.
- Un código corto de solo números es fácil de adivinar si hubiera intentos ilimitados; el bloqueo lo compensa, pero uno más largo (6+ caracteres con letras) es mejor. Es una segunda llave: **no sustituye** a la contraseña del panel.
- No protege la copia automática de la nube (esa es privada en Supabase y la hace el servidor, no una persona).

## Copia con el código incluido (para quien programa)

```bash
node --env-file=.env scripts/respaldo-completo.js
```

Hace lo mismo que la descarga y además mete el **código con todo su historial** (`codigo/repositorio.bundle`; se recupera con `git clone repositorio.bundle web`). Se guarda en `./respaldos-locales/` (git la ignora). `--salida CARPETA` cambia el destino, `--sin-codigo` lo omite.

## Restaurar

Primero **mira qué cambiaría** (no toca nada):

```bash
node --env-file=.env scripts/restaurar.js respaldo-2026-03-05_14-30-ab12cd34.zip
```

Si estás de acuerdo, **aplícalo**:

```bash
node --env-file=.env scripts/restaurar.js respaldo-2026-03-05_14-30-ab12cd34.zip --aplicar
```

- Antes de escribir guarda una copia de lo que hay ahora en `respaldos-locales/` (por si te arrepientes).
- Comprueba las huellas: si el archivo está dañado, incompleto o fue modificado, **se niega y no toca nada**.
- **No borra nada.** Un texto que exista ahora y no esté en el respaldo se queda como está.
- Solo acepta fotos dentro de `assets/` con nombres normales; rechaza rutas raras.
- El `.env` necesita `SUPABASE_URL` y `SUPABASE_SERVICE_KEY` (la clave secreta).

## Si pasa lo peor

| Qué se perdió | Cómo se recupera |
|---|---|
| Una foto equivocada | Panel → Fotos → «Volver a la original». |
| Un texto equivocado | Restaurar la última copia (solo se pisan los textos que traiga). Un texto traducido a máquina que no te gustó: «Deshacer la traducción» justo después de guardar. |
| Todo el proyecto de Supabase | Crear otro proyecto, ejecutar `supabase/01-esquema.sql`, poner las 3 claves en Railway, y `restaurar.js` con tu última copia descargada. |
| El servicio de Railway | Crear otro, conectar el repositorio de GitHub y poner las variables. Los textos siguen en Supabase. |
| El repositorio de GitHub | `git clone` desde cualquier copia que tengas (o el `.bundle` de la copia completa). |

## Límites honestos

- Si pierdes Supabase **y** nunca descargaste una copia, solo quedan los textos de la última actualización de `data/contenido.json` y las fotos originales de GitHub: se pierden los cambios hechos desde el panel después.
- La copia automática depende de que el servidor esté encendido. Si Railway está caído, no se hace.
- Verificado en el Supabase **real** (2026-12-04): se creó solo el almacén privado `respaldos`, se subió la primera copia automática, se descargó y su simulación de restauración (`restaurar.js` sin `--aplicar`) la leyó y comparó bien. **No se ha ejecutado `--aplicar` contra el real** (esa parte solo se probó con un Supabase de mentira, `scripts/probar-respaldo.js`, 81 comprobaciones). Haz tú una prueba segura: descarga una copia y ejecuta `restaurar.js` **sin** `--aplicar`.
