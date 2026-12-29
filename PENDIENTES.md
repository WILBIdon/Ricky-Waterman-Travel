# PENDIENTES — lo que queda (2026-12-04)

Ordenado por importancia. Lo que dice **Tú** lo tiene que hacer el dueño; lo que dice **Código** lo puedo hacer yo cuando lo pidas.

## 1. Para que lo nuevo funcione al 100 % (Tú, 10 minutos)

| # | Qué | Dónde | Por qué |
|---|---|---|---|
| 1 | Poner **`ANTHROPIC_API_KEY`** | Railway → Variables (clave de console.anthropic.com; pon un límite de gasto mensual allí) | Sin ella, la traducción automática del panel está apagada: el panel lo avisa y guarda solo lo que escribes. Cuesta céntimos al mes con el uso normal. |
| 1b | Poner **`RESPALDO_CLAVE`** con el código que elegiste para el botón de respaldo | Railway → Variables | Es lo que activa el candado del botón (ver `RESPALDO.md`). Sin ella el botón solo pide entrar al panel. No lo escribo en el repositorio porque es público. |
| 2 | **Descargar una copia** y guardarla fuera de Supabase | `/admin` → Respaldo → «Descargar copia completa» | La copia automática vive en el mismo Supabase: protege de un error tuyo, no de perder el proyecto. Hazlo una vez al mes y antes de cambios grandes. |
| 3 | Mirar que el almacén `respaldos` sea **privado** | Supabase → Storage (no debe decir «Public») | Se crea solo y privado ~90 s después de cada arranque del servidor. Si alguien lo pusiera público, el servidor deja de subir copias y el panel avisa en rojo. |
| 4 | Definir **`EMAIL_CONTACTO`** | Railway → Variables | Sin ella no se publica ningún correo (solo WhatsApp). Falta que digas cuál. |
| 5 | Definir **`SITIO_URL`** cuando exista el dominio propio (p. ej. `https://watermanexperiencetour.com`) | Railway → Variables | Para que `canonical`, `hreflang` y el sitemap usen tu dominio y no el de Railway. |

## 2. Antes de lanzar de verdad (Tú)

- **Legal (Austria/UE):** Impressum, política de privacidad y consentimiento del boletín. Es obligatorio para una web que vende a Europa y no lo puedo redactar yo con validez legal: lo tiene que revisar un abogado o un servicio especializado.
- **Revisión de alemán e inglés por una persona nativa.** Están hechos con IA (los de panel, además, se marcan «por revisar»). Para vender a Europa, un nativo debería leer al menos Inicio, Tours y Destinos y la tienda.
- **Precios de las camisas:** siguen siendo de muestra (€29/€32). Avísame cuando tengas los reales y los actualizo. (Los Roques ya se aclaró: US$ 6.900 por persona, vuelo no incluido — a diferencia de Choroní/Margarita/Coche, que sí lo incluyen.)
- **Plan de Supabase:** el plan gratuito **se pausa tras ~1 semana sin actividad** y entonces la web cae a los textos del repositorio y el panel no deja editar. Opciones: plan de pago (unos US$ 25/mes) o una visita periódica automática.

## 3. Contenido que falta (Tú)

- Foto real de **Caracas** (hoy hay una ilustración provisional) y foto real de **la Casa** en Choroní (hoy es una playa).
- Día 3 del tour (plan B): la frase sobre navegar/surfear del documento original es ambigua; se publicó corregida de ortografía.
- Color «arena» de fondo: no hubo respuesta.
- **Vídeos de la tripulación:** las 3 tarjetas (Ricky, Pedro, Carlos) siguen cargando el mismo vídeo de relleno, tres veces. Ya se cambió a la versión ligera (`hero-video-movil.mp4`, 1,8 MB en vez de 6 MB: 18 MB → 5,6 MB en esa página), pero sigue siendo el mismo vídeo repetido. Cuando haya fotos o vídeos propios de cada persona, cambiarlos.

## 4. Mejoras posibles (Código, cuando quieras)

- **CSP más estricta:** hoy la web pública permite scripts y estilos «en línea» porque el menú, el selector de idioma y la tienda los usan. Se puede pasar a nonces moviendo esos scripts a archivos; no es urgente porque ya se bloquean terceros, marcos y formularios ajenos.
- **Avisar por correo** si falla el respaldo automático (hoy el aviso solo se ve en el panel).
- **Fotos del respaldo en la copia automática:** si algún día las fotos cambiadas pasan de ~45 MB, la copia de la nube dejará las fotos fuera y avisará; la descarga completa desde el panel seguirá llevándolas.
- Revisar con el cliente la configuración de Railway: que el despliegue automático desde `main` siga activo y que haya un límite de gasto.

## 5. Lo que NO puedo prometer

- **Posiciones en Google ni citas en ChatGPT/Claude/Perplexity.** Dejé la web bien hecha y legible para buscadores y asistentes (datos estructurados, `llms.txt`, preguntas frecuentes en 3 idiomas, velocidad), pero nadie controla quién te recomienda. Se ve en semanas, con Search Console (conviene darla de alta y enviar `/sitemap.xml`).
- **Que `restaurar.js --aplicar` funcione en tu Supabase real al primer intento.** Lo demás ya se verificó en el real: el almacén privado se creó, la primera copia automática se subió y su simulación de restauración la leyó bien. La escritura (`--aplicar`) solo se probó con un Supabase de mentira (81 comprobaciones); antes de fiarte de ella, descarga una copia y lee la simulación.
- **La traducción automática con la API real.** Se probó contra un servidor falso con la misma forma; la primera traducción real conviene mirarla.

## 6. Cosas que ya están hechas (para no repetirlas)

La tripulación en el menú · traducción automática en el panel · móvil (toques de 44 px, letra mínima de 14 px) · SEO/GEO y velocidad · seguridad (cabeceras, fallo de lectura de archivos corregido, CMS antiguo fuera) · respaldo automático y descarga · restaurar con simulación. Detalle en `AVANCES.md` y `RESPALDO.md`.

**Auditoría de accesibilidad (2026-12-29, con `axe-core` sobre las 11 páginas × 3 idiomas, móvil y escritorio — 0 violaciones tras el arreglo):**
- Contraste insuficiente (fallaba WCAG AA) en: el botón "Reservar"/CTA naranja de todo el sitio (2.82:1 → 4.77:1), el botón "Pedir por WhatsApp" de la tienda (1.98:1 → 6.79:1), el precio de las camisas, las etiquetas Talla/Color, el aviso "¿Verlo en inglés/alemán?" y el texto del pie de página. Corregido cambiando el color de texto, no el color de marca.
- Orden de encabezados roto (saltaba de h2 a h4) en el pie de página y en la galería de fotos de Ricky: ahora h3.
- El logo repetía su texto dos veces para quien usa lector de pantalla (una vez como `alt`, otra como texto visible): ahora el texto visible se marca `aria-hidden`.
- El menú móvil y el botón flotante de WhatsApp quedaban fuera de cualquier región de navegación para lectores de pantalla: ahora están contenidos en `<nav>`/`<aside>`.
- Vídeos de la tripulación a la versión ligera (ver más arriba).
- Todas las suites existentes siguen en verde tras estos cambios: `probar-idiomas.js` (3497), `probar-seo.js` (916), `probar-seguridad.js` (213).

**Margarita y Coche separados en Tours y Destinos (2026-12-29):** ya no comparten tarjeta. Cada uno tiene su propia foto, titular, descripción, 3 etiquetas, precio y botón "Descubre…", igual que Choroní y Los Roques. Coche usa la foto de kitesurf que ya estaba preparada en `assets/dest-coche.webp` (antes solo se veía al pasar el mouse sobre la tarjeta compartida). Los textos de precio para los datos estructurados (JSON-LD) en `lib/seo.js` se actualizaron a las claves nuevas. Sigue pendiente la foto real de la Casa en Choroní (distinto punto, arriba).

**Limpieza de archivos (2026-12-29):** se quitó `uploads/` del repositorio (6 fotos originales, 6,9 MB, ninguna se servía ya). Siguen recuperables del historial de git si algún día hacen falta. El único nombre de archivo con espacio que quedaba (`chorini new.jpeg`) se corrigió antes de borrarlo; `assets/` ya estaba limpio de tildes y espacios.
