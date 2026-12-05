# Avances — 4 tareas nuevas (Los Roques, Surf, Casa, Tienda)

**Última actualización:** 2026-11-11
**Estado:** ✅ **Las 4 tareas están completas, verificadas en navegador y subidas.**

---

## ✅ Tarea 1 — Los Roques, experiencia de 10 días

**Archivo nuevo: `destino-roques.html`**

Construido con el **contenido auténtico del CMS legado** (`data/cms_db.json`), que era
de la versión vieja del sitio sobre Los Roques. No se inventó nada: Cayo Francisquí,
Cayo de Agua, Gran Roque, downwinders, vuelo chárter de 40 min, grupos de 10-15,
posadas B&B, Reef-Safe / Zero Plastic.

- Hero con la ruta **Europa → Los Roques → Europa**
- Franja de datos: 10 días · Todo el año · 18-25 kts · 10-15 personas
- La ruta en 3 bloques (ida / 10 días en el archipiélago / vuelta)
- Bloque de temporada, 6 tarjetas de "qué te espera", 5 de deportes, galería y CTA
- Añadido también como **4º destino en la home** (`#destinos`), con tema propio en dorado

## ✅ Tarea 2 — Deporte Surf

Añadido como 5ª tarjeta en la sección `#deportes` de `index.html`.

La grilla estaba fijada a `repeat(4, 1fr)` y los colores de icono acababan en
`nth-child(4)`, así que un 5º elemento la rompía. Arreglado:
`repeat(auto-fit, minmax(195px, 1fr))`, `max-width` a 1180px, color para el 5º icono
y tarjetas más compactas. **Verificado: los 5 deportes caben en una sola fila a 1280px.**

## ✅ Tarea 3 — Casa Ricky Waterman Experience

Nueva sección en `destino-choroni.html`, entre "Qué te espera" y "Deportes".
Es el **alojamiento base del tour**: foto con badge, texto, 6 características
(habitaciones, comidas, cercanía a la playa, guardado de equipos, terraza,
punto de salida) y CTA propio a WhatsApp.

## ✅ Tarea 4 — Micro tienda de camisas

- **`tienda.html`** — página completa de la tienda
- **Sección de muestra al final de `index.html`**, justo antes del footer (como pediste)
- **`assets/js/shop.js`** — lógica compartida por ambas

4 camisas (Waterman Classic, Kitesurf Caribe, Los Roques 18–25 kts, Choroní Tambores)
con selector de talla y color. Al pulsar "Pedir por WhatsApp" se abre un chat con
modelo, talla, color y precio ya escritos. Sin pasarela de pago.

Los mockups son **SVG inline** (no hay fotos de camisas en `assets/`), y el estampado
**invierte su color automáticamente** según la luminancia de la camisa elegida, para
que siempre contraste.

---

---

## 2026-11-11 — Número real de WhatsApp + títulos más pequeños en móvil

### WhatsApp real

`+43 677 64216757` (Austria) sustituye al relleno `584120000000` en las **46
referencias**: los 8 `.html` (nav, menú móvil, CTAs, footer, botón flotante),
`assets/js/shop.js` y el `telephone` del schema.org de `index.html`.

Queda fuera a propósito el CMS legado (`assets/js/admin.js`, `data/cms_db.json`),
que conserva `+58 412 000 0000`. `admin.js` está huérfano — no lo carga ningún
HTML — así que no lo ve ningún visitante.

### Títulos más pequeños en móvil

**37 declaraciones** en 8 archivos. El método importa: casi todos los títulos ya
usaban `clamp(min, Xvw, max)`, y en un móvil el término `vw` siempre queda por
debajo del mínimo, así que **es el mínimo el que manda**. Bajando sólo el mínimo,
el móvil encoge y **el escritorio no cambia ni un píxel** — verificado midiendo a
1280px antes y después: lista de tamaños idéntica.

Los 3 tamaños fijos (`.gallery-head h2`, `.itin-card h3`, `.sport-card h3`) se
convirtieron a `clamp()` con el valor viejo como máximo, con el mismo efecto.

| Título | Antes | Ahora |
|---|---|---|
| `.gallery-head h2` | 40 px | 32 px |
| `.dest-hero-content h1` (destinos, tienda) | 38,4 px | 32 px |
| `.cta h2` (cierre de todas las páginas) | 35,2 px | 30,4 px |
| `.ricky-hero-text h1` | 35,2 px | 30,4 px |
| `.dest-text / .sports-head / .itin-head / .shop-head h2` | 32 px | 28 px |
| `.hero h1` (home) | 30,4 px | 27,2 px |
| `.ricky-banner-text / .casa-text h2` | 28,8 px | 25,6 px |
| `.itin-card h3` | 24 px | 21,6 px |
| `.sport-card h3` | 21,6 px | 20 px |

Entre −7 % y −20 %: más recorte cuanto más grande era el título. `.info-card h3`
(18,4 px) se dejó igual, ya estaba en el límite de lo legible.

Ojo: 19 de esas declaraciones estaban **inline en el HTML**, no en el CSS — sobre
todo en las páginas de destino. Una media query no las habría tocado.

**El cache-buster subió de `?v=2.4` a `?v=2.5`** en los 8 `.html`. Sin eso, quien
ya hubiera visitado el sitio seguiría viendo la hoja de estilos vieja.

Verificado en las 8 páginas a 375 px: ningún desborde horizontal.

---

## 2026-11-11 (2) — La marca pasa del verde al azul

El cliente dijo que casi no le gusta el negro y que prefiere la gama de azules
sobre los verdes. Se aplicó la **opción A (Azul océano)** de las tres que se le
presentaron.

### Alcance real: 104 apariciones, no 5 variables

La paleta no vivía solo en `:root`. Había verdes escritos a mano por todo el
proyecto — `#122a26` aparecía **40 veces**, la mayoría inline en el HTML. En
total **20 valores verdes distintos en 104 apariciones**, en el CSS y en los
8 `.html`.

### Cómo se transformaron

No se eligieron 104 colores a mano. Los verdes estaban todos en un rango de
matiz muy cerrado (162°–195°), así que se aplicó una transformación por bandas
de luminosidad:

- **Estructura** (luz < 30 %): matiz +40° (tope 218°), saturación ×1,35 (tope
  72 %), luz **+6,5 puntos**. Ese empujón de luz es lo que responde al "casi no
  me gusta el negro": los fondos dejan de leerse como negro y pasan a azul marino.
- **Acentos** (luz ≥ 30 %): matiz +18°, saturación y luz intactas. El turquesa se
  vuelve cian azulado sin perder el carácter caribeño.

Las 5 variables de marca de `:root` se fijaron a mano para que coincidieran
exactamente con la opción A que vio el cliente:

| Variable | Antes | Ahora |
|---|---|---|
| `--ink` | `#122a26` | `#14304d` |
| `--deep` | `#183a34` | `#1b4268` |
| `--ocean` | `#1e4a43` | `#215a86` |
| `--turq` | `#1fc7b6` | `#22b5d8` |
| `--turq-soft` | `#79e3d6` | `#8ad8ec` |

### Lo que NO se tocó

- **Coral, mango y dorado.** Son la energía de la marca, y sobre azul marino
  contrastan mejor que sobre verde: son colores opuestos. Los botones de
  "Reservar" resaltan más que antes.
- **El verde de WhatsApp** (`#25D366`, `#1da851`): sus 8 apariciones intactas.
  Es el color de una marca ajena, no de la nuestra.
- Arena, papel y hielo.

**Cache-buster a `?v=2.6`.**

### Si hay que cambiar de opinión

La transformación es un script por bandas de luminosidad, no una lista escrita a
mano. Cambiar a la opción B (Caribe claro) o C (Azul noche) es volver a correrlo
con otras constantes. Comparación de las tres:
https://claude.ai/code/artifact/56094589-9801-4b7f-bc9b-769e6b9498c0

### Sobre el briefing del cliente

El documento de Drive (`Briefing Diseño Web.docx`) **está prácticamente vacío**:
es una plantilla de briefing de agencia sin rellenar. El único campo con texto es
la lista de valores de marca, y parece el menú de opciones de la propia plantilla,
no una elección del cliente. No contiene fotos ni cambios para el itinerario.

---

## 2026-11-11 (3) — Foto real de Ricky

`assets/ricky-waterman.webp` (1200×1200, **93 KB**) sustituye a
`assets/ricky-portrait.png` (656 KB) en sus 3 referencias: el hero de
`ricky.html`, el banner de la home y el `og:image` de la vista previa al
compartir. El hero pasó a `loading="eager"` + `fetchpriority="high"` porque
está sobre el pliegue y es el elemento LCP de esa página.

El `alt` ahora describe la foto de verdad: "Ricky Waterman saliendo del agua
con su tabla de kitesurf".

### Por qué importaba

La foto anterior **era generada por IA**: un hombre genérico con camisa azul en
una playa, presentado como Ricky Waterman en la página "Sobre Ricky" y en la
vista previa de WhatsApp y redes. En un negocio construido sobre la marca
personal de una persona real, eso es un problema de credibilidad, no de diseño.

### ⚠️ Queda otra foto falsa

`assets/ricky-surfing-youth.png` (1 MB), en `ricky.html`, también es generada
por IA y es **un tercer hombre distinto**. Se delata sola: el texto de la tabla
("Venezuela", "Los Roques") está escrito **en espejo**. Hace falta una foto real
para reemplazarla.

`assets/ricky-portrait.png` queda en el repo sin que nada la referencie (656 KB
muertos). Se puede borrar cuando se confirme que no hace falta.

---

## 2026-11-11 (4) — Llegó el material del cliente

El cliente bajó el Drive y lo dejó en la carpeta del proyecto. Está ordenado en
`material-cliente/` (excluido del repo: GitHub rechazó un zip de 117 MB que se
coló en un commit; ese commit se reescribió antes de subir).

**146 archivos, ~624 MB**, extraídos en `material-cliente/extraido/`:
Choroní (33), Los Roques (27 + 10 de César), Coche (14 + video de la posada),
**Canaima/Salto Ángel (50)**, Transporte (3), Ilustraciones (8: lettering de cada
destino). Muchos HEIC de iPhone: convertir antes de usar.

**`Ajuste Web RICKY.docx`** — lo que faltaba. Contiene:

1. **Itinerario real de 15 días**, día a día: Choroní 4d · Margarita 5d · Coche 6d
   (difiere del actual: la web dice "3 destinos, 15 días" con otro reparto)
2. **Bio de Ricky en primera persona** (Ricardo Parada, Viena) + textos por
   destino en su voz — reemplaza el texto genérico de ricky.html
3. Copy nuevo "Descubre tres caras de Venezuela: ciudad, naturaleza y Caribe"
4. **Ajustes pedidos:**
   - Sección/botón "Canaima — Próximamente" con fotos del Salto Ángel y texto de
     expectativa (sin precio, lista de espera)
   - **Incluir Caracas** como parada (los turistas duermen ahí al menos 1 noche)
   - **GDPR:** estudiar si WhatsApp desde la web es viable en la UE; quizá pasar
     a correo + casilla de consentimiento
   - Duda sobre el fondo color arena ("¿turquesa? ¿un color que estimule compra?")
5. Cotizaciones (15d US$4.390 ref · Choroní 7n US$2.800 · Margarita US$2.890 ·
   Coche US$3.090) — **el propio doc dice NO publicarlas como precio garantizado**

## Pendientes (necesitan datos tuyos)

| # | Qué falta | Dónde |
|---|---|---|
| 1 | **Precio de Los Roques.** No se inventó: el CTA dice "Consulta tu fecha" + "Pide tu presupuesto" | `destino-roques.html` |
| 2 | **Precios reales de las camisas.** Ahora son de referencia (€29 / €32), marcados con el badge "Muestra de tienda" | `tienda.html`, `index.html` |
| 3 | **Foto real de la Casa.** Se usa `choroni-paraiso.webp`, que es una playa de Choroní, no la casa | `destino-choroni.html` |

## ⚠️ Fallo preexistente detectado (no introducido por este trabajo)

**El logo del nav mide 160px fijos y no tiene regla responsive.** En móvil (375px)
ocupa 160px de alto y el wordmark se desborda hasta los 493px, quedando cortado
bajo el botón de hamburguesa. Afecta a **todas las páginas del sitio**, no solo a
las nuevas. Está en `assets/css/styles.css`, regla `.nav-logo img`.

No se tocó por estar fuera del encargo. Se arregla con una media query que reduzca
el logo en pantallas pequeñas.

---

## Decisiones tomadas

**Temporada de Los Roques.** El contenido original decía viento constante "de
Noviembre a Junio"; tú pediste "en cualquier momento del año". Se redactaron ambas
sin contradicción: salidas todo el año + nota franca de que la temporada fuerte de
viento es noviembre-junio y que fuera de esos meses el plan se ajusta hacia buceo,
snorkel y paddle.

**Surf NO en Los Roques.** Los Roques es un spot de **agua plana** — es justo lo que
lo hace bueno para kite y wing. Poner surf de olas ahí sería falso. En esa página hay
una línea que remite el surf a Choroní y Margarita, que es donde el contenido original
sí lo menciona (Playa Grande y Parguito). El Surf como deporte está en la home.

---

## Pendientes de antes (siguen abiertos)

De [ESTRUCTURA-WEB.md](ESTRUCTURA-WEB.md):

1. ~~**WhatsApp de relleno**~~ **Resuelto (2026-11-11):** número real `+43 677 64216757` aplicado en las 46 referencias (8 `.html` + `assets/js/shop.js`) y en el `telephone` del schema.org. Queda fuera a propósito el CMS legado (`assets/js/admin.js`, `data/cms_db.json`), que no se sirve a los visitantes
2. `choroni-panorama.webp` pesa **6,2 MB** y se carga dos veces en la home. `choroni-paraiso.webp` es de 4032×3024 para un hueco de 420px
3. `sitemap.xml` no existe, y `robots.txt` apunta a un dominio distinto al del schema.org. Las 2 páginas nuevas tampoco están en él
4. CMS legado: `admin.js` huérfano y APIs sin autenticación en `server.js`

---

# Sesión 2026-11-14 · Fase 1 del Plan V2: el contenido sale del HTML

## Lo que se hizo

Los **565 bloques de texto** de las 8 páginas (4.699 palabras) ya no viven en
las plantillas: están en `data/contenido.json`, con una columna por idioma
(`es` lleno, `de` y `en` vacíos, listos para la fase 3). Las plantillas los
piden con `t('clave')`.

| Archivo | Para qué |
|---|---|
| `scripts/extraer-contenido.js` | Hizo la extracción. Idempotente: la segunda pasada extrae 0 |
| `lib/contenido.js` | De dónde salen los textos. Supabase si hay claves, con `data/contenido.json` **siempre** como respaldo |
| `supabase/01-esquema.sql` | Tablas `contenido` y `medios`, disparador de fecha, políticas RLS |
| `scripts/sembrar-supabase.js` | Sube el JSON a la base sin pisar traducciones ya escritas |

Las claves salen de los comentarios que ya organizaban las plantillas, así que
son legibles: `index.hero.h1`, `destino-choroni.info-grid.div-4`.

`render.js` ahora renderiza en **dos pasos** (cuerpo y luego base). Hacía falta:
base.njk inserta el cuerpo con `| safe`, y nunjucks no vuelve a procesar una
cadena insertada, así que las llamadas `t()` del cuerpo se veían literales en
la web. Se detectó justo con la comparación antes/después.

## Verificación

- Las 8 páginas renderizadas **antes y después son idénticas** tras normalizar
  espacios y entidades. 0 llamadas `t()` sin resolver, 0 claves faltantes
- El servidor responde 200 en `/`, `/index.html`, `/destino-roques.html`,
  `/tienda.html`, `/ricky.html`
- Con `SUPABASE_URL` y clave **falsas**, la web sigue sirviendo del respaldo y
  no se cae: era el riesgo apuntado en el plan
- Idioma inexistente o traducción vacía → cae al español
- Clave inexistente → `[[clave]]` visible en desarrollo, vacío en producción
- `data/`, `lib/`, `scripts/` y `supabase/` dan **404** desde internet

## Diferencias cosméticas, a propósito

El texto guardado lleva los espacios colapsados: un traductor no debe heredar
la sangría del HTML. Y una comilla literal de la nota de la tienda ahora sale
como `&quot;`, que el navegador muestra igual; se escapa en vez de insertarse
en crudo porque ese valor no lleva marcado.

## Lo que NO se hizo, y por qué

**Ejecutar el SQL y sembrar la base.** Hacen falta las claves de Supabase, que
no están en el proyecto: no hay `.env`, ni carpeta `supabase/` previa, ni la
dependencia instalada. Mientras no lleguen, la web funciona leyendo del JSON
del repo.

**Borrar el zip de Choroní de la raíz (394 MB).** Se comprobó que sus 33
archivos están todos en `material-cliente/extraido/`, así que es seguro
borrarlo, pero el permiso de borrado quedó denegado. Comando:
`rm "Choroni Fotos -20261112T035153Z-1-001.zip"`

## ⚠️ Deuda que entra con esta fase

**81 de las 565 claves son de tipo `html`** y se insertan con `| safe` (son los
párrafos con `<strong>` dentro, y los enlaces con icono). En cuanto el panel de
la fase 2 permita escribirlas, hay que **sanear en la escritura**: si no, quien
entre al panel puede inyectar un `<script>` en la web. Las otras 484 se escapan
solas.

**Los emoji de las rejillas de información (45) y el lettering dentro de los
SVG de las camisas no se extrajeron.** Son decoración y dibujo, no contenido.
Si algún día hay que traducir el lettering, habrá que tratarlo como imagen.

---

# Sesión 2026-11-14 (cont.) · Cómo conectar Supabase, y un fallo real encontrado antes de tocar datos

## Lo que se preparó

Para que conectar Supabase sea copiar y pegar en vez de improvisar:

| Archivo | Para qué |
|---|---|
| `SUPABASE-PASOS.md` | Los 5 pasos exactos, con capturas en texto de dónde está cada botón |
| `.env.ejemplo` | Plantilla para copiar a `.env` (que ya estaba en `.gitignore`) |
| `scripts/probar-supabase.js` | Diagnóstico de 7 puntos: variables, conexión, tabla, filas, **si la clave pública puede escribir cuando no debería**, traducciones faltantes |
| Atajos en `package.json` | `npm run supabase:probar`, `supabase:sembrar`, `supabase:sembrar:simular` |

## Fallo real encontrado antes de que tocara datos

Se lanzó una revisión adversarial (4 revisores independientes + verificación
cruzada) sobre todo lo de Supabase, por ser la última oportunidad de pillar
algo antes de que el usuario ejecutara el SQL y sembrara contra una base real.

**Supabase corta las respuestas de su API en 1.000 filas por defecto (`max_rows`),
y no avisa.** Hoy hay 565 claves, así que no se nota. Pero tanto
`lib/contenido.js` (la lectura en producción) como `scripts/sembrar-supabase.js`
(la siembra) leían la tabla con una sola petición sin paginar. En cuanto el
contenido pasara de 1.000 filas —con 3 idiomas y 2 páginas más es cuestión de
tiempo—, la siembra habría credo que las filas que no vio no existían, y les
habría **borrado el alemán y el inglés que ya estuvieran escritos**. Se
confirmó contra la documentación de Supabase/PostgREST, no por intuición.

**Arreglado:** `lib/supabase-rest.js`, nuevo. Pagina con la cabecera `Range`
hasta agotar la tabla, con un tope de seguridad por si el servidor la
ignorara. Probado contra un servidor de mentira con 2.500 filas simuladas en
3 páginas: las 2.500 volvieron, sin duplicados ni huecos. Lo usan tanto
`lib/contenido.js` como `scripts/sembrar-supabase.js`.

De paso, el mismo módulo le puso **plazo a cada petición** (10 s de lectura,
20 s de subida): antes un `fetch` que se quedara colgado a medias podía dejar
la caché de contenido sin refrescar para siempre, sin que nadie se enterara.

También se blindó `lib/contenido.js` contra una respuesta de Supabase con
**0 filas** (tabla creada pero aún no sembrada): antes se habría sustituido
el buen contenido en memoria por nada; ahora esa respuesta se descarta y se
conserva lo que había.

## Verificado de nuevo tras el cambio

- Sintaxis de los 5 archivos tocados, limpia
- Sin Supabase configurado: sigue sirviendo del repo
- Con host inventado: `fetch failed` capturado, no rompe, conserva la caché
- Render de las 8 páginas: sin diferencias tras el cambio
- Paginación contra 2.500 filas simuladas: completas, sin duplicados
- Servidor real: los archivos nuevos (`lib/`, `scripts/`, `.env.ejemplo`) dan 404

## Pendiente

Ejecutar los 5 pasos de `SUPABASE-PASOS.md`: sacar las claves, pegarlas en
`.env`, correr el SQL en el panel, y `npm run supabase:probar` seguido de
`npm run supabase:sembrar`. Es lo único que falta para cerrar del todo la
fase 1.

---

# Sesión 2026-11-14 (cont. 2) · Revisión adversarial: 4 fallos reales, uno ya en producción

## Qué se hizo

Se lanzó una revisión en 4 dimensiones (REST, SQL, caché/respaldo, secretos)
sobre todo lo de Supabase antes de que el usuario tocara una base real. La
verificación cruzada se cortó a medias por el límite de uso de la sesión
(14 de 21 agentes fallaron con "session limit"), así que **no se confió en
el resultado automático** ("sin hallazgos"): se leyeron a mano los informes
de los 4 revisores que sí alcanzaron a terminar, y cada hallazgo se verificó
de nuevo por cuenta propia —leyendo el código, o reproduciéndolo contra un
servidor real o uno simulado— antes de tocar nada.

## Hallazgo grave: fuga de archivos ya en el `server.js` desplegado

**No es nuevo de esta sesión.** `server.js` filtraba archivos públicos
comparando `req.path`, que Express **no decodifica** `%2F`. Una URL con la
barra codificada pasaba el filtro como si fuera un nombre de archivo de la
raíz, y el `express.static` del final **sí** la decodificaba y bajaba a la
subcarpeta real.

**Probado contra el servidor real, sin tocar nada antes:**
`GET /material-cliente%2Fextraido%2F...JPG` → **200, foto real del cliente
(99.773 bytes)**. La misma ruta sin codificar daba 404, como se esperaba.

**Alcance real en el sitio desplegado hoy:** si Railway despliega desde
GitHub (como indican los commits previos), `material-cliente/` nunca llega
al contenedor porque está en `.gitignore`. Revisando qué archivos con
extensión "pública" sí están versionados fuera de `assets/`/`uploads/`, solo
aparecen `robots.txt` y `sitemap.xml`, que ya son públicos. **No se
confirmó un archivo sensible filtrándose en el sitio en vivo hoy**, pero el
mecanismo de protección estaba roto igual, y si alguna vez se despliega con
`railway up` (sube el disco local, no el repo) en vez de por git,
`material-cliente/` sí iría en el contenedor y sí sería descargable así.

**Arreglado en dos capas:**
1. [server.js](server.js) decodifica la ruta antes de decidir si es pública
2. [.dockerignore](.dockerignore) ahora excluye `material-cliente/` también, por si el día de mañana el despliegue no es por git

Verificado: el bypass da 404 ahora; `/`, las 8 páginas, `/assets/`,
`/uploads/` y `/robots.txt` siguen en 200.

## Hallazgo grave: la política de escritura de Supabase quedaba abierta a cualquiera que se registrara

`supabase/01-esquema.sql` tenía `for all to authenticated using (true) with
check (true))`. `authenticated` no es "Ricky": es cualquiera con sesión, y en
un proyecto Supabase nuevo el registro por email está **abierto por
defecto**. Cualquiera con la clave pública (que va al navegador por diseño)
podía registrarse gratis y borrar o reescribir las 565 filas.

**Arreglado:** se retiró esa política. No hace falta ninguna para escribir
hoy: la siembra y el servidor usan `service_role`, que se salta RLS. Queda
documentado en el propio SQL cómo acotarla al usuario de Ricky cuando exista,
en la fase 2. El mismo boceto desactualizado en `PLAN-V2-MULTIIDIOMA.md` se
corrigió de paso.

## Hallazgo medio: el diagnóstico de seguridad daba un FALLO falso

El paso 6 de `scripts/probar-supabase.js` probaba la escritura con un PATCH
sobre una clave inexistente. Bajo RLS, un PATCH que no toca ninguna fila
visible **siempre** responde 2xx, proteja o no proteja la política: la
prueba no podía distinguir los dos casos, y con las políticas bien puestas
habría dicho igual "LA CLAVE PÚBLICA PUEDE ESCRIBIR" justo antes de sembrar.

**Arreglado:** se cambió a un INSERT (si RLS bloquea, sí da 401/403 de
verdad) sobre una clave desechable, que se borra sola con la clave de
servicio si llega a colarse. Probado contra un PostgREST simulado en los dos
escenarios —protegido y abierto— y distingue correctamente en los dos.

## Hallazgos medios en `lib/contenido.js`, encontrados y arreglados

1. **Una fila de Supabase con los 3 idiomas vacíos borraba el respaldo
   bueno.** La mezcla era por clave entera (`Object.assign`), no por campo:
   si alguien vaciaba una celda en el editor de Supabase para reescribirla,
   el texto desaparecía de la web durante el TTL en vez de seguir
   mostrándose desde el repo.
2. **`recargar()` podía devolver una lectura que había arrancado ANTES del
   guardado que la pidió**, si ya había un refresco periódico en vuelo, y de
   paso se comía la invalidación: el próximo refresco de verdad tardaba otro
   minuto completo. No tiene ningún llamador todavía (es para el panel de la
   fase 2), pero se arregló ahora que estaba fresco el análisis.

**Arreglado:** fusión campo a campo con `fusionar()`, y `recargar()`
encadena una lectura nueva cuando hace falta en vez de reutilizar una vieja.
Probado con Supabase simulado en 5 escenarios, incluido el de la carrera:
dos `recargar()` solapados, exactamente 2 lecturas de red, gana la más
reciente.

## Verificación final tras todos los arreglos

Sintaxis limpia en los 6 archivos tocados. Las 5 pruebas de `contenido.js`
en verde. El servidor real: el bypass cerrado, las 8 páginas y los assets
siguen en 200. El render de las 8 páginas, sin diferencias.

## Nota sobre el propio proceso

Ninguno de estos 4 fallos lo encontró la verificación automática: se cortó
a medio camino por el límite de uso, y su resultado final ("sin hallazgos")
habría sido una conclusión falsa si se hubiera tomado tal cual. Se detectaron
leyendo a mano lo que sí alcanzaron a reportar los revisores, y confirmando
cada uno por cuenta propia antes de actuar.

---

# Sesión 2026-11-15 · Publicado en producción y listo para Supabase

## Cómo despliega la web (confirmado por el usuario)

`git push` a `main` en GitHub → Railway recoge el cambio y despliega solo.
Nunca se usa `railway up` desde el disco. Por tanto `material-cliente/`, que
está en `.gitignore`, **nunca llega** a producción: el bypass `%2F` de ayer
no podía exponerla en el sitio en vivo. Queda cerrado igual.

Consecuencia práctica: **subir a GitHub es publicar.** Un commit local no
cambia nada en la web hasta el push.

## Lo que se publicó

Los 3 commits de la fase 1 (`dc487a6`, `5af5df3`, `b09093c`) estaban solo en
local. Con el visto bueno del usuario se hizo el push (`6ca57cc..b09093c`).

## URL de producción

**https://ricky-waterman-travel.up.railway.app** — no estaba escrita en
ningún sitio del repo ni en GitHub; se encontró probando nombres plausibles y
se confirmó por el `<title>` y el contenido. Los dominios que figuran en
`sitemap.xml` y `robots.txt` siguen sin existir.

## Verificado en producción, al minuto del push

| Comprobación | Resultado |
|---|---|
| `/`, `/destino-roques.html`, `/ricky.html` | 200 |
| Sonda del filtro de archivos: `GET /node_modules%2Fmkdirp%2Fbin%2Fusage.txt` | **404** (con el `server.js` viejo daba 200) |
| Marcador de la fase 1 en `tienda.html` (`&quot;Pedir por WhatsApp&quot;`) | presente: la web ya sirve los textos desde `data/contenido.json` |

Es decir: la fase 1 y los 4 arreglos de seguridad **ya están en vivo**, y sin
claves de Supabase en Railway la web funciona igual que antes, leyendo del
JSON del repo.

## Preparado para Supabase

- El proyecto de Supabase existe, está sano y en **Irlanda (eu-west-1)**: la
  región correcta para el RGPD. "No migrations": el SQL aún no se ha
  ejecutado, así que la política de escritura vieja nunca llegó a estar activa.
- `.env` creado a partir de `.env.ejemplo`, con la URL puesta y las dos claves
  en blanco para que el usuario las pegue. Está en `.gitignore`.
- El proyecto responde desde esta máquina (401 sin claves: alcanzable).
- El "GitHub" que aparece en el panel de Supabase es su propia integración
  para migraciones; no tiene relación con el despliegue de Railway.

## Lo que falta, y lo tiene que hacer el usuario

Pasos 1, 3 y 5 de `SUPABASE-PASOS.md`: pegar las claves en `.env`, ejecutar
el SQL en el SQL Editor y poner las dos variables en Railway. El paso 4
(`npm run supabase:probar` y `npm run supabase:sembrar`) lo puede correr
Claude en cuanto estén las claves.

---

# Sesión 2026-11-15 (cont.) · Supabase cambió el sistema de claves

## Lo que pasó

Al abrir Settings → API Keys, el panel ya no muestra `anon` y `service_role`:
muestra el **sistema nuevo**, con una **Publishable key** (`sb_publishable_…`)
y una **Secret key** (`sb_secret_…`), más un aviso de que las antiguas se
retiran. Todo el código estaba escrito para las antiguas.

**La diferencia que rompía todo:** las claves nuevas **no son JWT**, y la
pasarela de Supabase **rechaza con 401** cualquier clave que llegue en
`Authorization: Bearer` sin ser un JWT. El código las mandaba siempre en
`apikey` **y** en `Bearer`, como se hacía con las antiguas.

Demostrado contra una pasarela simulada que replica ese rechazo:

| Cómo se mandaba | Resultado |
|---|---|
| Antes: `apikey` + `Authorization: Bearer` | **401** |
| Ahora: solo `apikey` (si la clave es nueva) | 206 |

O sea: con las claves que el usuario tiene delante, el primer `npm run
supabase:probar` habría fallado con un 401 sin explicación.

## Arreglo

`lib/supabase-rest.js` detecta la generación por el prefijo (`sb_…` nueva,
`eyJ…` antigua) y manda `Bearer` **solo** con las antiguas. Las dos
generaciones funcionan, así que no importa cuál use. Lo consumen
`sembrar-supabase.js`, `probar-supabase.js` y `lib/contenido.js`.

## Tres fallos más, encontrados probando los errores que puede cometer al copiar

1. **El panel muestra la clave truncada con `…`**. Si la selecciona con el
   ratón en vez de usar el botón de copiar, pega una clave incompleta que
   *empieza bien* y pasaba la detección. Ahora el paso 2 trata 401/403 como
   fallo fatal y dice que la clave pudo copiarse incompleta.
2. **Claves cruzadas** (la pública en la variable de la secreta): el
   diagnóstico seguía adelante dando resultados engañosos —leer funciona con
   la pública, escribir no—. Ahora **para en el paso 1** y dice cuál va en
   cuál. La siembra también se niega antes de empezar, en vez de fallar a
   mitad de la subida.
3. **Espacio o salto de línea arrastrado al pegar**: un salto de línea rompe
   `fetch` con "invalid header value", un error que no menciona para nada el
   carácter sobrante. Ahora se recorta en los tres sitios que leen claves.

## Verificado (pasarela simulada que rechaza Bearer no-JWT, como la real)

| Escenario | Resultado |
|---|---|
| Diagnóstico con claves nuevas, RLS bien | los 7 pasos OK |
| Siembra de las 565 claves con `sb_secret_` | 565/565, cuadran |
| Claves cruzadas | para en el paso 1, salida 1 |
| Siembra con la clave pública | se niega antes de empezar |
| Clave con salto de línea | funciona (antes rompía) |
| Claves antiguas (JWT) | siguen funcionando, con aviso de retirada |
| RLS mal puesta, claves nuevas | lo detecta y borra la fila de prueba |

Regresión: render de las 8 páginas sin diferencias, la web sin Supabase sigue
sirviendo del repo, servidor real en 200 y el bypass `%2F` en 404.

## Guía actualizada

`SUPABASE-PASOS.md` y `.env.ejemplo` describen el panel nuevo: dónde está
cada bloque, qué clave va en qué variable, el icono de copiar (importante,
por lo del truncado), qué hacer con el aviso de las claves antiguas, y cómo
revocar la secreta si se filtra.

---

# Sesión 2026-12-02 · Fase 2 del Plan V2: el panel `/admin`

## Lo que se hizo

Ricky ya puede editar los textos de la web sin tocar código. El panel está
**construido y probado en local contra un Supabase simulado**; está apagado en
producción hasta que se pongan dos variables nuevas (ver `SUPABASE-PASOS.md`,
paso 6).

| Archivo | Para qué |
|---|---|
| `lib/admin.js` | Rutas del panel: login, sesión, listar y guardar |
| `lib/sanitizar.js` | Saneado del HTML que se escribe desde el panel |
| `admin/index.html`, `app.js`, `app.css` | La interfaz (sin dependencias, compatible con CSP estricta) |
| `lib/contenido.js` | Nuevo `guardar()` (upsert) y `lecturaAlDia()` |
| `lib/supabase-rest.js` | Nuevo `subirFilas()` |
| `server.js` | Monta `/admin` antes del filtro de archivos; `trust proxy`; manejador de errores |
| `package.json` | Dependencia nueva: `sanitize-html` |

## Cómo funciona

- **Login:** email y contraseña del usuario creado en Supabase Auth. El servidor
  los comprueba contra Supabase y **no guarda ni la contraseña ni los tokens**.
  Entrega una cookie firmada (HttpOnly, SameSite=Strict, 8 h); la firma sale de
  la clave secreta que ya existe, sin un secreto nuevo.
- **Quién entra:** solo los emails de `ADMIN_EMAILS` **y** con el email
  confirmado en Supabase. Cualquier otro usuario de Supabase, aunque exista,
  recibe el mismo mensaje que una contraseña mala (no se revela quién está
  autorizado). 8 fallos desde una IP bloquean 15 minutos.
- **Quién escribe:** solo el servidor, con la clave secreta. El navegador nunca
  habla con Supabase.
- **Apagado por defecto:** si falta cualquiera de `SUPABASE_URL`,
  `SUPABASE_SERVICE_KEY`, `SUPABASE_ANON_KEY` o `ADMIN_EMAILS`, `/admin` da 404.
- **Guardar:** upsert solo de las columnas que cambiaron, no un PATCH (si la
  fila aún no existe en la base, un PATCH no toca nada y responde 2xx: la
  edición se perdería sin avisar). Editar solo el alemán no pisa un español que
  otra pestaña acabe de guardar. Tras guardar se refresca la caché y el cambio
  se ve al instante en la web.

## Hallazgo importante: el tipo de la base no sirve para decidir qué sanear

La deuda anotada en la fase 1 decía que había que sanear las 81 claves `html`.
**No bastaba.** Cruzando las plantillas con la base se vio que **16 claves
marcadas como `texto` se insertan igualmente con `| safe`** (p. ej.
`comun.footer.p-2`, varias de la micro tienda). Si el panel solo hubiera
saneado el tipo `html`, esas 16 habrían sido un agujero: quien entrara al panel
podía meter un `<script>` y ejecutarlo en el navegador de todos los visitantes.

`lib/sanitizar.js` lee de las propias plantillas qué claves van sin escapar y
sanea esas (97 en total) más las de tipo `html`. Si una plantilla cambia, el
saneado la sigue solo.

Solo se admite: negrita, cursiva, salto de línea, `span`/`small` con color,
iconos Font Awesome y enlaces (`http`, `https`, `mailto`, `tel` y relativos).
Probado con 22 ataques (`<script>`, `onerror`, `javascript:` con tabulador y con
entidades, `data:`, `//host`, `style` con `url()` o `position:fixed`,
`<iframe>`, `<form>`, `<base>`…): todos neutralizados. Los 97 textos reales de
la web **no pierden ningún formato** al pasar por el saneador.

## Otras decisiones

- **El panel se niega a editar si la última lectura de Supabase falló.** Sin
  esa lectura, la caché podría ser solo el respaldo del repo, y guardar encima
  de textos que en la base están más nuevos los pisaría sin que nadie lo notara.
- **El español no puede quedar vacío** (es el respaldo de los otros dos idiomas).
  El alemán y el inglés sí: vuelven a "sin traducir" y la web muestra el español.
- **Solo se editan claves que ya existen.** El panel no crea filas inventadas.
- **Anti-CSRF:** además de SameSite=Strict, las peticiones que escriben exigen
  la cabecera `X-Admin: 1` y JSON; una web ajena no puede mandarlas.
- **`/api/sesion` responde 200 con `ok:false`** sin sesión, no 401: preguntar si
  hay sesión no es un error y llenaba la consola de 401 en cada visita.
- **Manejador de errores global** en `server.js`: un JSON mal formado en
  cualquier POST hacía que Express devolviera el rastro interno del error
  (rutas de archivos del servidor) cuando `NODE_ENV` no es `production`.

## Dependencias

`npm audit` marcaba 3 avisos en producción, todos de Express (`body-parser`
alta, `proxy-addr` crítica —suplantación de IP, que afecta al cálculo de IP del
límite de intentos—, `qs` moderada). Se aplicó `npm audit fix` **sin forzar
cambios mayores** (Express 4.22.3): ahora **0 vulnerabilidades** en producción.
`npm ci --omit=dev`, como lo hace el Dockerfile, funciona con el lock nuevo.

## Verificado

Contra un Supabase simulado que replica la pasarela real (rechaza claves nuevas
mandadas como Bearer), PostgREST (Range, upsert que solo toca las columnas
enviadas, CHECK de tipo) y GoTrue:

- **API, 84 comprobaciones:** login (contraseña mala, usuario válido pero no
  administrador, email sin confirmar, anti-CSRF, JSON roto sin rastro interno),
  cookie (HttpOnly/SameSite, caducada, firma falsa, cuerpo cambiado, email fuera
  de `ADMIN_EMAILS`), guardado (idiomas por separado, español vacío, clave
  inexistente o con inyección, 4001 caracteres, NUL), saneado sobre claves `html`
  y sobre claves `texto` con `| safe`, escape de las de texto plano, Supabase
  caído / sin tabla / Auth caído o limitado, límite de intentos (el noveno
  intento con la contraseña buena también se bloquea), `/lib`, `/server.js`,
  `/data`, `/.env` y variantes con `%2F` y `%2e%2e` en 404, y las 8 páginas
  públicas en 200 en todo momento.
- **Navegador (Playwright), 30 comprobaciones:** login, filtros, edición,
  guardado, español vacío, HTML malicioso (no se ejecuta nada ni en el panel ni
  en la web), aviso al cambiar de filtro con cambios sin guardar, móvil de 375 px
  sin desborde, salir, y **cero errores de consola, CSP incluida**.
- **Panel apagado** (sin `ADMIN_EMAILS`): `/admin`, `/admin/app.js` y
  `/admin/api/sesion` dan 404; la web pública sigue en 200.

## Lo que NO se pudo comprobar

**Nada se ha probado contra el Supabase real**: el SQL sigue sin ejecutarse y no
hay claves en esta máquina. Dos supuestos descansan en el comportamiento
documentado de Supabase y se verán la primera vez que alguien entre:

1. Que la respuesta de `POST /auth/v1/token` incluye `user.email_confirmed_at`
   (o `confirmed_at`). Si no, el login fallaría con "Email o contraseña
   incorrectos" aunque sean buenos; el registro del servidor dice el motivo.
2. Que Railway pone un solo proxy delante (`trust proxy` = 1). Si hubiera dos,
   el límite de intentos agruparía a todos los visitantes en una IP.

## Cifras

`data/contenido.json` tiene **571 claves**, no 565 como decían los documentos:
las seis nuevas (deportes de Los Roques) llegaron con el commit `4f1ad1e` del 15-nov.
`SUPABASE-PASOS.md` ya lo dice bien; las entradas antiguas de este diario se
dejan como estaban, por ser histórico.

## Pendiente (lo tiene que hacer una persona)

1. Pagar Railway (avisaba "subscription past due").
2. Supabase: ejecutar `supabase/01-esquema.sql`.
3. `npm run supabase:probar` y `npm run supabase:sembrar` con el `.env` local.
4. Pasos 5 y 6 de `SUPABASE-PASOS.md`: variables en Railway, usuario de Ricky,
   cerrar el registro.
5. Decidir el plan de Supabase: el Free se pausa por inactividad, y con el
   proyecto en pausa el panel no puede ni entrar ni guardar.

---

# Sesión 2026-12-04 · Panel v2: editor visual, fotos y cara amable

## Qué pidió Ricky (vía el dueño del proyecto)
1. Que los estilos de los textos (negrita, colores, mayúsculas) **no se rompan ni se vean como código**.
2. Poder **administrar y cambiar las fotos**, guardándolas en Supabase.
3. Un panel **más humano e intuitivo**, no "plano y robot".

## Antes de nada: un incidente
Al pasar el panel a `main`, la web pública estuvo **caída unos 8-10 minutos** (502). Causa: `sanitize-html` exige Node ≥ 22.12 y el `Dockerfile` usaba `node:18-alpine`; con Node 18 el servidor moría al arrancar (`ERR_REQUIRE_ESM`). Se había probado todo con Node 22 y no con el de Railway. **Arreglo:** `node:22-alpine` y `engines` ≥ 22.12 (commit `ddd4247`). Lección: probar también con la versión de Node del Dockerfile.

## Lo que se hizo

| Archivo | Para qué |
|---|---|
| `admin/editor.js` (nuevo) | Editor visual: negrita/cursiva/enlace con botones; iconos como pieza; pegar solo texto; Intro = `<br>` |
| `admin/fotos.js` (nuevo) | Pestaña de fotos: elegir, encuadrar, vista previa, subir, volver a la original, arrastrar y soltar |
| `admin/recorte.js` (nuevo) | Micro editor de fotos: recuadro con la forma que la foto tiene en la web, mover y zoom, salida estándar (WebP, ≤1920 px, ~450 KB) |
| `admin/app.js`, `app.css`, `index.html` | Rehechos: páginas con progreso, nombres en español, borradores, "Guardar todo", traducciones plegables, móvil |
| `lib/medios.js` (nuevo) | Inventario de fotos (se lee de las plantillas), Storage, sustitución al servir |
| `lib/admin.js` | Rutas `GET/PUT/DELETE /api/medios`; CSP deja ver Supabase y `blob:` |
| `render.js` | Una línea: `medios.aplicar(...)` sobre el HTML final |

## Cómo funciona lo de las fotos
- La web sigue pidiendo `assets/roques-g1.webp` en sus plantillas. Si Ricky la cambió, al servir la página se sustituye **esa ruta** por la de Supabase Storage (`?v=fecha` para romper cachés). Las plantillas y el diseño no se tocan.
- Sin cambios, o si Supabase falla: se sirven las del repo. Nunca una foto rota.
- Solo se pueden cambiar las **47 fotos que salen en las plantillas** (la lista se lee de ahí, no hay lista que mantener). No: vídeos, las 2 imágenes del CSS, fotos de la tienda.
- El servidor comprueba los primeros bytes (WebP/PNG/JPG real; el tipo que dice el navegador no se cree), máximo 8 MB, y solo acepta rutas del inventario.
- El bucket `medios` (público, solo imágenes) se creó en el Supabase real el 2026-12-04 al probar la API de Storage; el código también lo crea solo si falta. La tabla `medios` ya venía en `supabase/01-esquema.sql`: **no hace falta SQL nuevo**.
- Las descripciones (`alt`) ya eran textos del panel en 3 idiomas: no se duplicaron.

## Editor de encuadre (micro editor de fotos)
Pedido por el cliente: "estandarizar todas para que no se pueda subir cosas erradas, que se recorte y se vuelva web al subir".

**Decisión que se aparta de lo pedido, con motivo:** *no* se fuerza 1:1 a todas. De las 47 fotos de la web solo **9 son cuadradas**; hay 20 verticales, 6 en 16:9 y varias panorámicas ~3:1 (cabeceras). Forzar un cuadrado deformaría o cortaría las cabeceras. En su lugar, el recuadro **toma la forma que esa foto tiene en la web** (se mide al cargar la miniatura): panorámica → recuadro panorámico, cuadrada → cuadrado, vertical → vertical. Así sigue siendo imposible subir una forma equivocada.

- Se elige el archivo → se abre una ventana "Ajusta la foto" con el recuadro; se arrastra la foto, zoom con deslizador, rueda o teclas `+`/`-`, flechas para mover, "Centrar", Esc cancela.
- Aviso si la zona elegida mide menos de 1000 px de lado largo ("puede verse borrosa").
- Se rechaza **antes** de abrir el editor: archivos que no son JPG/PNG/WebP, ilegibles o con el lado largo < 400 px, con el motivo y las medidas.
- La salida es siempre **WebP**, lado largo ≤ **1920 px**, peso objetivo **≤ 450 KB** (baja calidad y tamaño por pasos hasta lograrlo). Muestra "Así quedaría", medidas, peso y cuánto pesaba la original. Si el navegador no sabe crear WebP, cae a JPEG.
- El servidor sigue validando de todos modos (bytes reales, ≤ 8 MB, ruta del inventario): el editor es comodidad, no seguridad.

## Sobre "los estilos se rompen"
Se comprobó con los 81 textos con formato: **ninguno perdía color ni negrita al guardar** (14 con `style`, 0 perdidos). El problema real era que Ricky veía `<span style="color:#fff">` y podía romperlo escribiendo encima. Ahora se ve el texto con su formato y el código no se muestra. Los colores claros (blanco, dorado) llevan un fondo oscuro de cortesía solo en el panel, para poder leerse.

## Verificado
Contra un Supabase simulado (ampliado con Storage y `medios`), Node 22:
- Panel: **77/77** en navegador real (Chromium): login, nombres, borradores entre páginas, formato, iconos, Intro, pegar, texto escrito como `<img onerror>` queda escapado, validaciones, traducciones, búsqueda, "Guardar todo", Ctrl+S, fotos (subir/cancelar/volver), móvil sin scroll horizontal, **consola sin errores ni violaciones de CSP**.
- Editor de encuadre: **27/27** en Chromium: la forma del recuadro coincide con la de la web (panorámica, cuadrada, vertical, ±3 %) y la salida la mantiene (±1 %); zoom ×3 reduce la zona a 1/3; arrastrar, Centrar, teclado, rueda, Cancelar y Esc no suben nada; foto de 3600×2400 con ruido sale ≤ 1920 px y ≤ 460 KB y es WebP real; foto de 300×200 y archivo que no es foto se rechazan sin abrir el editor; ventana cabe en móvil de 390 px; consola sin errores ni CSP.
- API de fotos: **58/58** (sin sesión, rutas trampa `../server.js`, HTML disfrazado de foto → 415, >8 MB → 413, restaurar, Supabase caído, tabla ausente).
- API de textos y seguridad: **84/84** (sin regresión). Sanitizador: todo OK.
- Las 8 páginas públicas salen **byte a byte iguales** a `main` mientras no se cambie ninguna foto.
- Con Supabase real: se probó la API de Storage con la clave secreta (crear bucket, subir, leer sin clave, borrar). **No** se ha subido una foto desde el panel real en el navegador, ni se ha probado el editor de encuadre contra el Supabase real (solo contra el simulado). Tampoco en móvil real: solo emulado a 390 px.

## Dos hallazgos de las pruebas, ya corregidos
- Intro en el editor metía un `\n` (en la web, un simple espacio) en vez de `<br>`.
- El navegador copia estilos en línea al aplicar negrita y la CSP del panel lo bloqueaba (error en consola): los colores del editor ahora se ven con clases CSS.

## Sin explicar
Una tanda de la prueba de API salió con 1 fallo la primera vez y no se reprodujo en 5 repeticiones posteriores (84/84 siempre). Sospecha: la primera lectura de la caché justo tras arrancar. No se pudo confirmar.

## Pendiente
1. Subir esta versión a `main` (está en la rama `claude/awesome-lamport-iq95ih`).
2. Probar en producción: entrar, cambiar un texto, cambiar una foto.
3. Mover **todas** las fotos originales a Storage y retirar `uploads/` (resto de la fase 4).
4. Fase 3: rutas `/de/ /en/ /es/` y traducciones.
5. Plan de Supabase: el Free se pausa por inactividad.

---

# Sesión 2026-12-04 (2) · Tours y Destinos, Caracas, Canaima, precios en US$ y €, alemán e inglés

Rama `claude/awesome-lamport-iq95ih`. **Ya está en `main` y en producción** (commit `e8c6265`, autorizado por el dueño del proyecto). Supabase sincronizado el mismo día con `scripts/sincronizar-contenido.js`: 571 filas previas (ninguna editada por Ricky), +256 nuevas, 19 textos de fábrica actualizados, 85 filas sin uso borradas, 486 traducciones DE y 486 EN rellenadas; segunda pasada sin cambios.

**Incidente de minutos:** entre el despliegue y la sincronización, 5 páginas mostraron «€3.499 ≈ €4.050 · vuelos no incluidos» (el texto viejo guardado en Supabase ganaba al nuevo). Si se repite un despliegue que cambia textos, correr la sincronización **inmediatamente** después (SUPABASE-PASOS.md, paso 7).

## Qué pidió Ricky (documento `Ajuste_Web_RICKY.docx`)
Reorganizar la web alrededor de **Tours y Destinos** y corregir textos y precios. Se omitieron las notas dirigidas a "Kiki", las tablas de costos y los márgenes (nada de eso se publica).

## Lo que se hizo
- **Página nueva `/destinos.html` ("Tours y Destinos")**: primero el tour de 15 días (texto de Ricky, itinerario día a día, precio de lanzamiento) y, a continuación y en el mismo scroll, Caracas, Choroní, Margarita y Coche, Los Roques y Canaima (próximamente).
- **Inicio**: el itinerario y los destinos salen. Después del botón principal y de la historia de Ricky queda un bloque ("Conoce nuestros destinos en el Caribe venezolano") que lleva a Tours y Destinos.
- **Páginas nuevas** `/destino-caracas.html` y `/destino-canaima.html`. Los Roques gana el texto de Ricky. "Tripulación" pasa a llamarse **Sobre nosotros** ("Confianza y pasión").
- **Precios** (valores del documento, vuelos incluidos, precio de lanzamiento) en **US$ y €** al cambio 1 € = 1,0827 US$ (BCE, 3-dic-2026): 15 días 4.390 ≈ 4.050 · Choroní desde 2.800 ≈ 2.590 · Margarita 2.790 ≈ 2.580 · Coche 2.990 ≈ 2.760 · Los Roques 6.900 ≈ 6.370. Caracas y Canaima sin precio. Actividades náuticas: "valor por confirmar". El precio anterior (3.499 €, "vuelos no incluidos") desaparece.
- **Coherencia de días**: las páginas de Choroní, Margarita y Coche decían "días 1–5 / 6–11 / 12–15"; ahora coinciden con el itinerario (1–4 / 5–9 / 10–15).
- **Contacto**: WhatsApp y, si se define la variable `EMAIL_CONTACTO` en Railway, también un botón de correo. Sin la variable no se publica ningún correo.
- **Menú**: más ancho por los nombres nuevos; ahora cabe en una línea, desaparece el nombre de la marca por debajo de 1180 px y pasa a hamburguesa por debajo de 1000 px (antes 860). Degradado suave arriba de los héroes para que el menú blanco se lea sobre fotos claras.
- **Traducción completa al alemán e inglés: 742 de 742 textos.** Se conservan etiquetas HTML, iconos y entidades idénticas al español (comprobado con un script: mismas etiquetas, mismos números, sin entidades dobladas) y las 11 páginas renderizan en `de` y `en` con la misma estructura HTML que en español. Tuteo en alemán ("du"). Formato: alemán `US$ 4.390 · ≈ € 4.050`, inglés `US$4,390 · ≈ €4,050`.
- **Script nuevo `scripts/sincronizar-contenido.js`** (ver `SUPABASE-PASOS.md`, paso 7): pone Supabase al día **sin pisar lo que Ricky haya editado**.

## Verificado
- Panel en navegador real: **77/77** (con una copia de los textos sin traducir: el contador "sin traducir" lo necesita). API de textos: **84/84**. Fotos: **58/58**. Editor de encuadre: **27/27**. Sincronización de Supabase contra el simulado: **15/15** (conserva español y alemán editados, no borra claves editadas, idempotente).
- Las 11 páginas públicas responden 200, sin textos faltantes ni errores de consola, sin desborde horizontal en 390 px; menú en una línea a 1440/1360/1280/1200 px y hamburguesa por debajo de 1000.
- Inventario de fotos del panel: 47 → 48.

## Límites de lo comprobado
- Las traducciones **no las ha revisado una persona nativa**. El alemán está escrito con cuidado (tuteo, vocabulario turístico) pero conviene una lectura de alguien que lo hable antes de promocionar la web en DE.
- Las traducciones ya están guardadas, pero **la web todavía solo se ve en español** hasta que se haga la **Fase 3** (rutas `/de/` `/en/`, selector de idioma, `hreflang`, `<html lang>`). Mientras tanto se ven en el panel.
- La foto de Caracas es una **ilustración provisional** (no hay foto real): hay que subir una desde el panel (pestaña Fotos).
- Los textos de la camiseta estampada ("18–25 NUDOS") son parte del diseño y siguen en español.

## Pendiente / preguntas abiertas
1. ~~Subir a `main` y sincronizar Supabase~~ (hecho).
3. Correo de contacto: definir `EMAIL_CONTACTO` en Railway cuando Ricky diga cuál.
4. Los Roques US$ 6.900: ¿por persona y con vuelo incluido? El documento no lo aclara; hoy solo dice "10 días".
5. Día 3 (plan B): la frase del documento sobre navegar/surfear es ambigua; se publicó tal cual, corregida de ortografía.
6. Margarita y Coche comparten una tarjeta en Tours y Destinos (con dos botones); se puede separar en dos.
7. Color "arena": no hubo respuesta.
8. Legal (Impressum, privacidad, consentimiento del boletín) y revisión de precios/tipo de cambio antes de lanzar.
9. Fase 3 (idiomas en la web) y plan de Supabase (el Free se pausa por inactividad).

---

# Sesión 2026-12-04 (3) · Fase 3: la web en alemán e inglés + fotos en el texto del tour

Rama `claude/awesome-lamport-iq95ih`, subida a `main` por orden del dueño del proyecto ("no pares para aprobación hasta que todo esté listo, testeado y subido a main").

## Tours y Destinos
- **"Tour aventura intensa:"** (y su versión alemana e inglesa) sale en **coral**; el resto del título sigue oscuro. Se hace con el mismo color que ya permite el panel (`<span style="color:var(--coral)">`), así que Ricky puede cambiarlo desde el editor.
- **Fotos que acompañan el texto largo del tour**: Choroní, Margarita y Coche llevan cada uno un collage (foto grande + foto pequeña ladeada, alternando de lado), y entre el cierre y la frase final hay una tira de tres fotos. En móvil el texto va primero y la foto debajo. Las 9 descripciones de foto están en los tres idiomas. Se usaron solo fotos que ya estaban en la web (no cambia el inventario del panel: siguen siendo 48 fotos únicas; Ricky puede cambiar cualquiera desde ahí).

## Fase 3 · Los tres idiomas (HECHA)
- **Direcciones**: español **sin cambios** en la raíz (`/`, `/destinos.html`…: ya están compartidas e indexadas); alemán en `/de/…`, inglés en `/en/…`. `/es/…` redirige (301) a la raíz para no tener dos copias. `/de` → `/de/`.
- **Cómo funciona** (`lib/idiomas.js`, `render.js`, `server.js`): las plantillas no cambian. Para `/de/` y `/en/` el HTML ya hecho se reescribe: `assets/foto.webp` → `/assets/foto.webp` y `destinos.html` → `/de/destinos.html`. Así ningún enlace puede quedarse sin su prefijo.
- **Selector de idioma**: botón con globo y desplegable en el menú de arriba, tres botones en el menú del móvil y una fila en el pie. Cada enlace lleva a *la misma página* en el otro idioma.
- **Para Google**: `<html lang>` según el idioma, `canonical`, `hreflang` es/de/en + `x-default` (= inglés), `og:locale`, imagen al compartir con dirección completa, datos estructurados (Schema.org) con la descripción en el idioma de la página. `sitemap.xml` y `robots.txt` ahora **se generan** (antes el sitemap no existía): una entrada por página e idioma con sus alternativas; la tienda queda fuera (`noindex`).
- **Aviso de idioma** (solo en páginas en español, solo en el navegador): quien llega con el navegador en alemán o inglés ve "Diese Seite gibt es auch auf Deutsch · Deutsch" / "This page is also available in English · English". Si elige idioma o lo cierra, no vuelve a salir. **No hay redirección automática**: Google rastrea desde EE. UU. con navegador en inglés y una redirección le escondería el español.
- **Mensajes de WhatsApp** (16 distintos) y el pedido de camisas de la tienda salían siempre en español: ahora están en la base, con alemán e inglés, y los edita el panel. Nombres de color de las camisas, igual.
- **Menú superior**: con el selector, el nombre de la marca en letras ya no cabía entre el logo y el menú; ahora solo aparece desde 1400 px (por debajo queda el logo, que ya dice "Ricky Waterman"). Medido a 1001–1920 px en los tres idiomas: sin choques.
- **Páginas de error (404)**: salen en el idioma de la dirección pedida y con sus estilos (antes, un 404 en una subcarpeta se veía sin CSS).
- **Dirección pública**: `canonical`, `hreflang` y sitemap usan el dominio por el que llega la visita (solo si parece un dominio normal) o, si se define, la variable **`SITIO_URL`** en Railway (ej. `https://watermanexperiencetour.com`). **Cuando haya dominio propio hay que definirla**, para que la URL de Railway no compita con él.

## Verificado
- `node scripts/probar-idiomas.js` (nuevo, sin servidor): 2.932 comprobaciones en 11 páginas × 3 idiomas, 0 fallos (lang, canonical, hreflang, sin `[[clave]]`, sin enlaces relativos en DE/EN, todos los recursos existen, enlaces internos dentro del mismo idioma, WhatsApp traducido). Se comprobó que **falla** (1.486 fallos) si se rompe la reescritura de enlaces.
- Servidor real: 51/51 (rutas, redirecciones, 404, sitemap de 30 URLs, robots, `Host` malicioso no se refleja, archivos internos siguen dando 404).
- Navegador real: 165 páginas (11 × 3 idiomas × 5 anchos de 360 a 1366 px): 0 desbordes horizontales, 0 imágenes rotas, 0 errores de consola. Aviso, selector (con Escape y clic fuera), menú móvil y pie revisados con capturas.
- Panel 77/77 · API 84/84 (ahora 778 textos) · Fotos 58/58 · Encuadre 27/27 · Sanear OK · Sincronización 19/19.

- **`sincronizar-contenido.js` mejorado**: ahora también actualiza el alemán/inglés cuando siguen siendo los de fábrica (antes solo rellenaba vacíos), y respeta los que Ricky corrigió. Ensayo contra la base simulada con el estado actual de producción: 36 filas nuevas, 1 español + 1 alemán + 1 inglés actualizados, 0 borradas; segunda pasada sin cambios.

## Límites
- El alemán y el inglés **no los ha revisado una persona nativa** (los textos nuevos de esta sesión tampoco).
- Los textos que ven los lectores de pantalla dependen de las mismas traducciones.
- Si en el futuro se añade una página, hay que añadirla en `contenido-paginas.json` (con `wa_clave`); el resto sale solo.

## Pendiente
Igual que antes (EMAIL_CONTACTO, Roques, día 3, Margarita+Coche, arena, legal, foto real de Caracas, Supabase Free) y además: **definir `SITIO_URL` cuando exista el dominio**.

---

# Sesión 2026-12-04 (4) · Los 5 puntos: tripulación, traducción automática, móvil, SEO/GEO, respaldo y seguridad

Plan en `PLAN-SIGUIENTE.md` (aprobado por el dueño con "sí"), seguimiento en `PROGRESO.md`. Rama `claude/awesome-lamport-iq95ih`.

## 1 · «La tripulación» en el menú
El enlace del menú (escritorio, móvil y pie) ya no dice «Sobre nosotros»: «La tripulación» / «Die Crew» / «The Crew». Es un texto editable del panel.

## 2 · Traducción automática en el panel
Al guardar un texto en un idioma, el servidor traduce los otros dos con Claude (`lib/traducir.js`, clave `ANTHROPIC_API_KEY`; opcional `TRADUCTOR_MODELO`). Sin clave el panel lo dice y guarda solo lo escrito.
- Interruptor «Traducir a los otros idiomas al guardar», «Deshacer la traducción», marca «por revisar» (solo en el navegador), «Traducir lo que falta» (rellena huecos sin pisar nada).
- Antes de guardar una traducción se comprueban etiquetas HTML, números, enlaces y largo; si algo no cuadra, ese idioma no se toca y se avisa. Tope de 200 traducciones por hora. El HTML traducido pasa por el mismo sanitizador que lo escrito a mano.
- Es traducción **automática**, no revisada por una persona nativa.
- Pruebas: `node scripts/probar-traduccion.js` (36) y el recorrido completo con servidores falsos (66 API + 38 panel + 8 sin clave). **No se llamó a la API real de Anthropic** (se probó con un servidor falso con la misma forma).

## 3 · Móvil
A 390 px: 334 zonas de toque menores de 44 px → 0; 117 textos menores de 14 px → 0 (quedan 8 del dibujo SVG de las camisas); párrafos de lectura de 15–16 px; WhatsApp flotante más pequeño; el aviso de idioma ya no tapa el botón; el menú móvil tiene scroll propio.

## 4 · SEO/GEO (Europa, DE/EN) y velocidad
Fuentes e iconos propios (sin Google Fonts ni Font Awesome), compresión brotli/gzip, caché larga, fotos pesadas reducidas, favicon, imágenes 1200×630 para compartir, metadatos DE/EN con palabras clave, «Datos clave» + preguntas frecuentes en 3 idiomas, JSON-LD (agencia, web, migas, viajes con precio, destinos, persona, FAQ), `llms.txt` / `llms-full.txt`, `robots.txt` con rastreadores de IA y sitemap con `lastmod`. Lighthouse móvil: Inicio 69 → 90, Destinos 67 → 80, Roques 71 → 96; SEO 100. `node scripts/probar-seo.js` (916 comprobaciones). **No hay garantía de posiciones ni de que un asistente de IA cite la web**: esto solo quita obstáculos.

## 5 · Seguridad y respaldo
- **Fallo real encontrado y corregido** (ya estaba en producción): `/assets/..%2fserver.js`, `/assets/..%2fpackage.json` y `/de/..%2fserver.js` devolvían el archivo del servidor (el filtro miraba el prefijo y `express.static` normalizaba después). Ahora se normaliza la ruta ya decodificada y se rechaza cualquier cosa que cambie, además de `\` y NUL.
- Cabeceras en todas las respuestas (`lib/seguridad.js`): CSP, HSTS (solo por https), anti-marcos, `nosniff`, Referrer-Policy, Permissions-Policy, COOP. La CSP permite estilos y scripts «en línea» porque la web los usa; corta terceros, objetos, marcos y formularios ajenos. El panel mantiene su CSP estricta propia.
- CMS antiguo retirado del servidor (API sin autenticación, `multer`, `ADMIN_TOKEN`, `data/cms_db.json`, `data/backups/`); Docker corre como usuario `node`; `npm audit` sin vulnerabilidades; sin secretos en el árbol ni en el historial.
- **Respaldo** (`RESPALDO.md`): copia automática cada 6 h al almacén **privado** `respaldos` de Supabase (solo si hubo cambios, últimas 30; se niega a subir si el almacén es público); pestaña **Respaldo** en el panel (estado, «Crear una copia ahora», descarga completa); `scripts/respaldo-completo.js` (con el código en un `git bundle`) y `scripts/restaurar.js` (simulación por defecto, `--aplicar` guarda antes lo que hay, comprueba huellas SHA-256, no borra nada). Zip propio sin dependencias (`lib/zip.js`). Pruebas: `node scripts/probar-respaldo.js` (81) + panel en navegador (38).
- Auditoría en navegador real de las 11 páginas × 3 idiomas × escritorio/móvil: 0 violaciones de CSP, 0 desbordes, 0 fotos rotas, menú móvil funcionando. Único aviso: las 3 tarjetas de la tripulación cargan el mismo vídeo de relleno (`hero-video.mp4`, 6 MB) y Chrome corta las peticiones repetidas (inofensivo, pero pesa; ver `PENDIENTES.md`).

- **Código del respaldo (opcional):** con `RESPALDO_CLAVE` en Railway, crear y descargar copias piden además ese código (comparación en tiempo constante, bloqueo global tras 5 fallos en 15 min, nunca en el repositorio ni en el navegador). 26 comprobaciones en navegador y API.

## 6 · Móvil: logo y vídeo de portada
- **Logo en móvil (≤ 860 px):** versión solo con el lettering «Ricky Waterman» (`assets/logo-movil-blanco.webp` en el menú, `assets/logo-movil-turquesa.webp` en el pie) mediante `<picture>`; en escritorio sigue el logo de siempre (160 px). Tamaños: menú 84 px (76 px en ≤ 600 px; baja a 56/52 px al hacer scroll), pie 56 px. Probado en 11 páginas × 3 idiomas × 2 anchos: sin desbordes ni choques con el botón del menú.
- **Vídeo de portada:** el móvil no lo reproducía si tenía activado el ahorro de datos, «reducir movimiento» o el modo de batería baja (iPhone). Ahora, en esos casos, aparece un botón de reproducir (`#hero-play`, texto en es/de/en en la clave `index.hero.reproducir`) que carga y arranca el vídeo al tocarlo. Un móvil normal lo sigue reproduciendo solo.
- **Segunda vuelta (el vídeo seguía sin verse en el móvil del dueño):** el botón estaba pegado abajo del todo y las barras del navegador del móvil lo tapaban. Ahora va en el flujo de la portada, justo encima del texto (68 px, nunca se monta sobre nada), y si el teléfono bloqueó el arranque, **un toque en cualquier parte de la página** también lo arranca. Con «reducir movimiento» o ahorro de datos NO arranca con un toque cualquiera (se respeta la preferencia): solo con el botón. Probado con reproducción real (avanza el tiempo del vídeo) simulando el bloqueo, en 4 móviles × 3 idiomas.
- **Causa de fondo encontrada:** el CSS se pedía como `styles.css?v=3.7` y el servidor lo guarda **un año** bajo esa dirección. Ese `3.7` estaba escrito a mano en `render.js` y no se subía al cambiar el CSS, así que los móviles que ya habían visitado la web seguían con el CSS viejo (sin logo nuevo, sin estilo del botón). Ahora `VERSION_CSS` y `VERSION_SHOP` salen de un hash del contenido de los archivos: cambian solas con cada cambio. Los iconos de pestaña llevan `?v=2`.
- Verificado en producción con iPhone 13 y Pixel 5 emulados (normal y con movimiento reducido) en los 3 idiomas.
- **Aviso honesto:** los logos de lettering se recrearon a partir de `assets/logo.png` porque los archivos enviados no llegaron como ficheros. Si quieres usar tus originales, súbelos a `assets/` con esos mismos nombres (`logo-movil-blanco.webp` y `logo-movil-turquesa.webp`, cuadrados y con fondo transparente).

## 7 · Retoque de textos y botón de reproducir (a petición del dueño)
- Se quitó la idea de «destinos por separado / einzeln / on its own» y se nombran los destinos, con un tono más cálido: bloque «Conoce nuestros destinos» del Inicio, bloque «Más destinos» de Tours y Destinos (ahora «Elige el destino que te llama»), la descripción para Google, la frase de Los Roques y 2 preguntas frecuentes. Es/de/en. Cambios mínimos: la estructura y el resto de textos no se tocaron.
- Botón de reproducir del vídeo: 50 px (antes 68), cristal oscuro con trazo fino dorado.
- Pendiente de decisión del dueño: hay otros textos del sitio redactados de forma literal; se puede hacer una pasada de revisión de tono página por página.

## 8 · Idiomas con banderas y pregunta de idioma por defecto
- **Selector con banderas** (español, inglés, alemán, en ese orden) en el menú, el menú móvil y el pie, en lugar del desplegable con texto. Banderas redondas en SVG propio (`views/parciales/sprite-banderas.njk` + macro `banderas.njk`), no emojis: en Windows los emojis de bandera salen como letras. La del idioma actual lleva un aro dorado. Cada enlace tiene `aria-label`/`title` con el nombre del idioma (lectores de pantalla) y zona de toque de 44 px en móvil.
- **Pregunta de idioma:** a quien entra por la portada en español con el navegador en inglés o alemán se le pregunta «¿Would you like to view this website in English?» con «Yes, in English / No, thanks» (en alemán igual). «Sí» lleva a la página en ese idioma y lo deja como **idioma por defecto**; «No» cierra la pregunta, no vuelve a preguntar y no cambia nada más. Navegador en español u otro idioma sin versión: no pregunta.
- **Cómo se elige el idioma de la pregunta:** por el **idioma del navegador** (la lista completa, no solo el primero), no por el país de la visita. Es más fiable (un alemán que vive en Venezuela tiene el navegador en alemán) y no envía ninguna IP a terceros ni pide permiso de ubicación. Primer idioma de la lista con versión (es/de/en); si no hay ninguno (francés, italiano, portugués, japonés…) se ofrece inglés; si es español, no se pregunta. Descartado a propósito: geolocalización por IP (mandaría la IP de cada visitante a un servicio externo —problema de privacidad en la UE, sin política de privacidad aún— y falla con viajeros y expatriados) y el permiso de ubicación del navegador (aviso intrusivo).
- **Idioma por defecto:** lo que se elige (una bandera o el «Sí») se guarda en el navegador (`localStorage`, clave `idioma-pref`) y la próxima vez la web se abre en ese idioma, en la misma página y conservando el ancla (script en la cabeza, antes de pintar). Los buscadores no tienen elección guardada, así que siguen viendo cada página en su idioma (sin redirecciones). No usa cookies.
- Textos nuevos/cambiados: `comun.idioma.sugerencia` (ahora es una pregunta), `comun.idioma.si`, `comun.idioma.no` (es/de/en). `scripts/probar-idiomas.js` ahora comprueba las banderas (3.497 comprobaciones).

## Límites
- Respaldo en el Supabase **real** (verificado tras el despliegue): el almacén `respaldos` se creó privado, subió la primera copia (110 KB) y su simulación de restauración la leyó bien. Sin ejecutar: `restaurar.js --aplicar` y el borrado de copias viejas (solo probados contra el Supabase simulado).
- Alemán e inglés siguen sin revisión de una persona nativa.


# Sesión 2026-12-05 (cont. 2) · Editor visual, como complemento del panel real

## Lo que pasó antes de este bloque

Un primer intento de esta sesión construyó un editor visual desde cero,
sobre una copia local que llevaba **19 días parada** (commit del 15 de
noviembre) mientras `origin/main` seguía avanzando sin que esta carpeta se
enterara. El `git push` se detuvo solo (no era fast-forward) antes de
pisar nada; el commit de ese intento quedó aparte, en la rama
`respaldo-editor-visual-2026-12-05`, y `main` se trajo a como está de
verdad en GitHub. Ya existía, en producción, un panel completo en `/admin`
(Supabase Auth + `ADMIN_EMAILS`, editor de texto, fotos con recorte,
traducción automática, respaldos) — mucho más que lo que se había
reconstruido a ciegas. Ese primer intento no sirve y no se usó nada de él.

## Lo que sí faltaba, y es lo que pidió el usuario

El panel real es una **lista de campos** por página, con un enlace "Ver
esta página en la web ↗" en pestaña nueva — no deja ver, en la propia
página, dónde está cada texto. Esto añade esa segunda forma de editar,
**reutilizando el panel real en vez de duplicarlo**:

- Misma sesión (`lib/admin.js`, la cookie firmada de siempre).
- Mismo guardado: `PUT /admin/api/contenido/:clave`.
- Mismo saneado: `sanitize-html` vía `lib/sanitizar.js`.

Ninguna de las 2.100+ llamadas a `t()` en las 11 plantillas cambió: en modo
edición, `t()` devuelve el mismo texto envuelto en un `<span
data-clave="...">`, apoyado en que nunjucks no reescapa un
`nunjucks.runtime.SafeString`. Fuera de modo edición, es exactamente el
`t()` de siempre.

## Cambios

- **`lib/admin.js`** (el único archivo ya existente y en producción que se
  tocó, dos líneas): la cookie de sesión pasa de `Path=/admin` a `Path=/`
  —la necesita el editor visual para detectar la sesión también fuera de
  `/admin`—, y se exporta `sesionDe` (la misma `leerSesion` de siempre) para
  que `server.js` pueda usarla en las páginas normales. Nada más cambia:
  login, límite de intentos, traducción, fotos y respaldos siguen igual.
- **`render.js`**: `envolverParaEdicion()` y `panelCamposOcultos()` (para
  alt/aria-label/SEO, que no se pueden resaltar sobre la página). Qué
  claves son "ocultas" no se adivina por el nombre: se **lee de las propias
  plantillas** qué `t('clave')` son el valor completo de un atributo —el
  mismo truco que ya usa `lib/sanitizar.js` para encontrar los `| safe`—,
  porque claves más nuevas como `comun.idioma.etiqueta` no siguen la vieja
  convención `-alt/-aria-label` y se habrían resaltado mal, rompiendo el
  HTML.
- **`server.js`**: las rutas de página comprueban `panel.sesionDe(req)`;
  con sesión, la respuesta es `Cache-Control: private, no-store` (antes de
  esto, cachear una página con el estado de ESA sesión habría podido
  mostrarle el panel a otra persona).
- Nuevos: `lib/etiquetas-amigables.js`, `views/parciales/admin-barra.njk`,
  `assets/js/admin-editor.js`.

## Verificado

| Prueba | Resultado |
|---|---|
| Render público (sin sesión), 11 páginas × 3 idiomas, antes vs. después | **idéntico, byte a byte** (`git stash` contra `origin/main`) |
| Login real contra una Auth de Supabase simulada, con `ADMIN_EMAILS` | cookie firmada, `Path=/` |
| `?editar=1` con sesión | 70 campos resaltados en `ricky.html`, popover y panel de ocultos (4 campos) |
| La misma URL sin `?editar=1`, con sesión | barra sí, resaltado no |
| Sin cookie o con una inválida | cero rastro del editor |
| Guardar un texto normal con `<script>` (vía el endpoint real) | se escapa en la página, no se ejecuta |
| Guardar un texto "html" con `<script>`, `onerror`, `javascript:` (vía `sanitize-html` real) | solo quedó `<strong>Hola</strong> <a>link</a>`; `ajustado: true` |
| Guardar sin sesión | 401 |
| `alt`/`aria-label` (incluida `comun.idioma.etiqueta`, que no sigue la convención de nombres) | sin `<span>`, el HTML no se rompe |

## Pendiente

El commit de este bloque queda preparado pero no se hizo solo: el usuario
pidió confirmar antes de `commit`/`push`, dado lo que pasó con el primer
intento. La rama `respaldo-editor-visual-2026-12-05` (el intento
descartado) sigue existiendo, local, por si se quiere revisar algo de ahí;
si no, se puede borrar.
