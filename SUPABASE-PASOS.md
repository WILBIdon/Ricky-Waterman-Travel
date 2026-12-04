# Cómo conectar Supabase

Cinco pasos. Los pasos 1, 2, 3 y 5 los haces tú porque hacen falta tus claves y
tu sesión del panel. El 4 lo puedo hacer yo.

Tiempo: unos 10 minutos.

---

## Antes de empezar: una regla

La clave secreta (`sb_secret_…`; en el sistema antiguo, `service_role`) **no
se pega en el chat, ni en un commit, ni en una captura**. Se salta todas las
barreras de seguridad: con ella se puede leer y reescribir toda la base.

Va en un archivo `.env` de tu máquina, que ya está en `.gitignore` y por tanto
nunca sube al repo. Yo puedo ejecutar los scripts leyendo ese archivo sin
necesidad de ver la clave.

Si alguna vez se te escapa en algún sitio público: en el panel de Supabase,
*Settings → API Keys*, menú de los tres puntos de la Secret key → **Revoke**,
creas una nueva con *New secret key*, y vuelves a hacer el paso 2 y el 5.

---

## Paso 1 · Sacar las claves

1. Entra en <https://supabase.com/dashboard> y abre tu proyecto.
2. Menú de la izquierda, abajo del todo: **Settings** (el engranaje).
3. Dentro de Settings, **API Keys**.
4. La página tiene dos bloques. Necesitas una clave de cada uno:

| Bloque | Lo que verás | En tu `.env` va en | ¿Secreto? |
|---|---|---|---|
| **Publishable key** | `sb_publishable_…` | `SUPABASE_ANON_KEY` | No, va al navegador |
| **Secret keys** | `sb_secret_…` (tapada con puntos) | `SUPABASE_SERVICE_KEY` | **Sí** |

En cada fila hay un icono de **copiar** a la derecha de la clave: úsalo, que
copia la clave entera. En la secreta, el icono del **ojo** la muestra y el de
copiar la copia sin necesidad de verla.

La **URL del proyecto** (`https://zkitgkcrhrnpmajshvdz.supabase.co`) ya está
puesta en tu `.env`; aparece en la portada del proyecto por si la necesitas.

> **¿Y el aviso de "Legacy API keys will be retired in early 2027"?** Supabase
> cambió el sistema de claves. Las antiguas (`anon` y `service_role`, que
> empiezan por `eyJ…`) siguen en el botón *View legacy API keys* y también
> funcionan con este código, pero se retiran. Usa las nuevas y olvídate del
> aviso.

> Si no tienes proyecto todavía: **New project**, nombre el que quieras,
> contraseña de base de datos la que quieras (guárdala, aunque no hace falta
> para esto) y **región: Frankfurt o Ireland**. La región importa: con los
> visitantes europeos y el RGPD, los datos no deberían salir de la UE.

---

## Paso 2 · Ponerlas en tu máquina

El archivo `.env` **ya está creado** en la carpeta del proyecto (2026-11-15),
con la URL puesta y las dos claves en blanco. Si no existiera, se crea así:

```bash
cp .env.ejemplo .env
```

Ábrelo y pega los dos valores que faltan. Queda así, pero con tus claves de
verdad:

```
SUPABASE_URL=https://zkitgkcrhrnpmajshvdz.supabase.co
SUPABASE_ANON_KEY=sb_publishable_...
SUPABASE_SERVICE_KEY=sb_secret_...
```

Sin comillas, sin espacios alrededor del `=`. Si en vez de las nuevas usas las
antiguas, empiezan por `eyJ…`; el código acepta las dos.

---

## Paso 3 · Crear las tablas

Esto no se puede hacer desde un script: crear tablas necesita tu sesión del
panel.

1. En Supabase, menú de la izquierda: **SQL Editor**.
2. **New query**.
3. Abre el archivo `supabase/01-esquema.sql` de este proyecto, copia **todo** su
   contenido y pégalo ahí.
4. Pulsa **Run** (o Cmd+Enter).

Debe decir *Success. No rows returned*. Eso es lo correcto: el SQL crea tablas,
no devuelve filas.

Se puede ejecutar más de una vez sin romper nada: está escrito para eso.

---

## Paso 4 · Comprobar y cargar los textos

Aquí ya puedo seguir yo. Dímelo y lo corro. O lo haces tú con estos dos
comandos, en este orden.

Primero, comprobar que todo está bien montado:

```bash
npm run supabase:probar
```

Te dice, una por una: si las variables están, si el proyecto responde, si la
tabla existe, cuántas filas hay, y **si la clave pública puede escribir cuando
no debería**. Esa última es la importante: es el tipo de agujero que ya tuvo
esta web una vez.

Si todo sale bien, cargar los 571 textos:

```bash
npm run supabase:sembrar
```

Para ver qué haría sin tocar nada:

```bash
npm run supabase:sembrar:simular
```

La siembra **no pisa traducciones** que ya estén escritas en la base. Se puede
repetir sin miedo.

Luego vuelve a correr `npm run supabase:probar`: ahora debe decir que las 571
claves cuadran.

---

## Paso 5 · Que funcione en producción

Lo anterior conecta tu máquina. Para que la web desplegada lea de Supabase hay
que darle las mismas variables a Railway.

1. Entra en <https://railway.app>, abre el proyecto de la web.
2. Pestaña **Variables**.
3. Añade dos:
   - `SUPABASE_URL` → la misma URL
   - `SUPABASE_SERVICE_KEY` → la clave secreta
4. Railway vuelve a desplegar solo.

`SUPABASE_ANON_KEY` ahí no hace falta **para que la web lea el contenido**. Sí
hace falta para el panel (paso 6).

---

## Qué pasa si algo falla

La web **no se cae**. `lib/contenido.js` lleva siempre `data/contenido.json` del
repo como respaldo en memoria: si Supabase no responde, o las variables están
mal, o aún no has hecho nada de esto, la web sigue mostrando los mismos textos
de siempre. Lo único que se pierde es poder editarlos desde fuera del código.

Está probado: con una URL y una clave inventadas, la web sigue sirviendo.

| Síntoma | Qué pasó |
|---|---|
| `falta SUPABASE_URL` | No existe `.env`, o está en otra carpeta |
| `la tabla no existe todavía` | Falta el paso 3 |
| `la base está vacía` | Falta el paso 4 |
| `LA CLAVE PÚBLICA PUEDE ESCRIBIR` | El SQL del paso 3 no se ejecutó entero. Vuelve a ejecutarlo |
| `faltan N claves por sembrar` | La siembra se cortó a medias. Vuelve a correrla |

---

## Paso 6 · Activar el panel (`/admin`)

El panel ya está en el código (fase 2). Está **apagado** hasta que existan las
cuatro variables; mientras tanto `/admin` da 404 y la web no se entera. Hay que
hacer esto **en este orden** (el orden importa por seguridad):

**6.1 · Crear el usuario de Ricky, antes que nada.**
Supabase → **Authentication** → **Users** → **Add user** → *Create new user*.
Pon su email y una contraseña larga, y **marca "Auto Confirm User"**. El panel
rechaza a quien no tenga el email confirmado.

**6.2 · Cerrar el registro.**
Supabase → **Authentication** → **Sign In / Providers** (en algunos paneles:
*Providers → Email*) → desactiva **"Allow new users to sign up"**.
Por defecto cualquiera puede registrarse. El panel ya filtra por email, pero
cerrar el registro quita el problema de raíz. Hazlo **después** de 6.1: si
alguien se registrara con el email de Ricky antes de que exista su cuenta, esa
cuenta quedaría ocupada.

**6.3 · Dos variables nuevas en Railway** (junto a las del paso 5):

| Variable | Valor |
|---|---|
| `SUPABASE_ANON_KEY` | la **Publishable key** (`sb_publishable_…`). Es pública por diseño |
| `ADMIN_EMAILS` | el email de Ricky. Varios, separados por comas |

Con las cuatro puestas (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`,
`SUPABASE_ANON_KEY`, `ADMIN_EMAILS`) Railway redespliega y aparece `/admin`.
En el registro de arranque del servidor se lee `Panel: activo en /admin`; si
falta alguna, dice cuál (`Panel: apagado (faltan variables: …)`).

**6.4 · Entrar.** `https://ricky-waterman-travel.up.railway.app/admin`, con el
email y la contraseña de 6.1.

### Qué puede y qué no puede hacer el panel

- **Textos:** editar los 571 textos en español, alemán e inglés. Se ven con su
  formato (negrita, colores, iconos) y **sin código**: solo se tocan las palabras.
  Se ve cuáles faltan por traducir, y los cambios aparecen al instante en la web.
- **Fotos:** cambiar cualquiera de las 47 fotos de la web. Se elige el archivo y
  se **encuadra**: el recuadro tiene la forma que esa foto tiene en la web (cuadrada,
  panorámica o vertical), así que siempre encaja. Se mueve y se hace zoom; después
  se ve cómo queda y se confirma. El tamaño y el peso se ajustan solos (WebP, máximo
  1920 px, unos 450 KB). Se rechazan archivos que no son foto o demasiado pequeños
  (menos de 400 px). Se puede volver a la original con un botón. Las fotos nuevas se guardan
  en Supabase Storage (almacén `medios`, que se crea solo la primera vez).
  Las descripciones de las fotos (`alt`) son textos normales: están en la pestaña
  Textos, en los tres idiomas.
- **No:** tocar el diseño, el CSS ni la estructura de las páginas. Tampoco se
  pueden cambiar desde aquí los vídeos, las dos imágenes que cita el CSS ni las
  fotos de la tienda (las pinta JavaScript).
- Si falta una traducción, la web muestra el español: nunca queda un hueco.
- El español no puede quedar vacío (es el respaldo de los otros dos idiomas).
- En los textos con formato solo se admite negrita, cursiva, salto de línea,
  iconos y enlaces. Lo demás se elimina al guardar.
- Lo escrito y sin guardar no se pierde al cambiar de página; hay un botón
  **Guardar todo** abajo.

### Si algo falla

| Síntoma | Qué pasó |
|---|---|
| `/admin` da 404 | Falta alguna de las 4 variables. Mira el registro de arranque |
| "Email o contraseña incorrectos" con los datos buenos | El email no está en `ADMIN_EMAILS`, o el usuario no tiene el email confirmado (en el registro del servidor aparece el motivo) |
| "No se pudo contactar con el servicio de acceso" | El proyecto de Supabase está **en pausa**: reanúdalo |
| "No es seguro editar" al cargar | El servidor no pudo leer la base. Casi siempre es la pausa, o el SQL del paso 3 sin ejecutar |
| "Demasiados intentos" | 8 fallos desde la misma conexión: se desbloquea solo a los 15 minutos |
| "Falta ejecutar el SQL" al guardar | Falta el paso 3 |
| "Falta la tabla de fotos" | Falta el paso 3 (la tabla `medios` va en el mismo SQL) |
| Una foto nueva no se ve en la web | Espera hasta 1 minuto y recarga con Ctrl+F5: el navegador puede tener la antigua |

---

## Paso 7 · Después de desplegar una versión que cambia textos

Cuando una versión nueva cambia textos que ya existen, quita claves o trae traducciones, la base (Supabase) tiene que ponerse al día. **Hazlo siempre después de que Railway termine de desplegar, nunca antes**: si se hace antes, la web antigua seguiría mostrando textos que ya no coinciden con su plantilla.

No uses `sembrar-supabase.js` para esto: **pisa el español de todas las filas** y borraría lo que Ricky haya editado desde el panel. Usa `sincronizar-contenido.js`, que necesita la versión anterior del archivo para saber qué texto era "de fábrica":

```bash
git show main:data/contenido.json > /tmp/contenido.antes.json
```

(Hazlo con la rama anterior a la actualización; si ya se fusionó a `main`, usa el commit anterior a la fusión.) Después, primero **simulando** (no escribe nada):

```bash
SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node scripts/sincronizar-contenido.js --antes /tmp/contenido.antes.json
```

Se lee el resumen: filas nuevas, textos de fábrica que se actualizan, textos que Ricky editó (se conservan y se listan), traducciones que se rellenan y filas sin uso que se borran. Si todo tiene sentido, se repite con `--aplicar`. Es seguro repetirlo: la segunda vez no hay nada que hacer.

Reglas: lo que Ricky haya escrito (español, alemán o inglés) **nunca se pisa**; solo se borran claves que ya no existen **y** que nadie tocó.

**Esta versión (fase 3 + fotos del tour) cambia 1 texto existente** (el título de "Tour aventura intensa", que ahora lleva color, en español, alemán e inglés) **y añade 36 claves** (fotos del tour, mensajes de WhatsApp, selector de idioma, pedido de camisas). Las claves nuevas se ven aunque no se sincronice (caen al JSON), pero el título del tour **no** hasta sincronizar: hazlo justo después del despliegue, con `--antes` = el `data/contenido.json` de la versión anterior a esta (`git show 17c1228:data/contenido.json`). Resultado esperado de la simulación: 36 filas por crear, 1 español, 1 alemán y 1 inglés de fábrica por actualizar, 0 borradas.

El script también actualiza ahora el **alemán y el inglés** cuando siguen siendo los de fábrica (antes solo rellenaba los vacíos); si Ricky los corrigió, se respetan.

**Versión «los 5 puntos» (tripulación, traducción automática, móvil, SEO/GEO, respaldo):** además de lo anterior cambia **3 textos en español** de metadatos, **varios metadatos en alemán/inglés** y añade **unas 60 claves** (SEO: datos clave, preguntas frecuentes, descripciones; menú «La tripulación»). Mismo procedimiento: simulación y luego `--aplicar`, con `--antes` = `git show 17c1228:data/contenido.json` si no se sincronizó nada desde entonces.

### El almacén `respaldos` (nuevo)
No hay que crearlo a mano: el servidor lo crea **privado** al hacer la primera copia (en unas horas, o al pulsar «Crear una copia ahora» en `/admin` → Respaldo). Para comprobarlo: Supabase → Storage → debe aparecer `respaldos` **sin** la etiqueta «Public». Si algún día aparece como público, el servidor deja de subir copias y el panel avisa en rojo. Ver `RESPALDO.md`.

## Y después de esto, ¿qué?

La **fase 2** (el panel) queda lista con el paso 6 y la **fase 3** (los tres idiomas) está hecha. Sigue la **fase 4** (mover todas las fotos a Storage). Cuando exista el dominio propio, define `SITIO_URL` en Railway (por ejemplo `https://watermanexperiencetour.com`) para que `canonical`, `hreflang` y el sitemap usen ese dominio y no el de Railway.
