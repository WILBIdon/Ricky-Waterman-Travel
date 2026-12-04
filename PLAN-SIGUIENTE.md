# Plan — 5 puntos pedidos el 2026-12-04 (pendiente de tu "sí")

Nada de esto está ejecutado. Con tu "sí" se hace todo seguido, hasta el final, sin volver a preguntar.

## Qué cubre tu "sí"
- Subir a `main` (Railway despliega solo).
- Escribir en Supabase de producción: sincronizar textos (incluye la sincronización **pendiente de la tanda anterior**: título del tour en color + 36 claves nuevas) y crear un almacén **privado** `respaldos`.
- Al final: aviso de "todo hecho" y un `PENDIENTES.md` con lo que depende de ti o de Ricky.

## Orden y por qué
1. La tripulación (rápido, desbloquea las traducciones).
2. Móvil.
3. SEO/GEO + velocidad (comparte trabajo con el móvil: imágenes pesadas).
4. Traducción automática en el panel.
5. Respaldo + seguridad.
6. Cierre: pruebas completas → `main` → Supabase → verificación en producción → aviso + `PENDIENTES.md`.

Después de cada punto: pruebas + commit + push a la **rama** (no a main) + `PROGRESO.md` actualizado. Si se acaba el contexto o los tokens a medias, no se pierde nada: en una sesión nueva basta decir "continúa" y se retoma en el primer paso sin marcar. (No puedo reanudarme yo solo entre sesiones; eso lo tienes que abrir tú.)

---

## 1 · "La tripulación", no "Sobre nosotros"
- ES **La tripulación** · DE **Die Crew** · EN **The Crew** (menú de arriba, menú móvil y etiqueta de la portada de esa página).
- Cambia texto existente → requiere la sincronización de Supabase (ya incluida).
- Prueba: ningún "Sobre nosotros / Über uns / About us" queda en la web.

## 2 · Escribes en un idioma y los otros se actualizan solos
- En el panel, al guardar un texto en cualquier idioma, los otros dos se traducen y se guardan en el acto. Interruptor "Traducir a los otros idiomas al guardar" (activado por defecto) y botón **Deshacer**.
- Cuidados: no se rompen las etiquetas ni los colores (misma validación de siempre), no se tocan números, precios, correos ni enlaces, y hay un glosario de nombres propios (Waterman Experience Tour, Choroní, Isla de Coche, Los Roques, Hobie Cat…). Tuteo en alemán.
- Si la traducción falla, se guarda solo lo que escribiste y el panel lo dice claro (nunca se pierde tu texto).
- Botón "Traducir lo que falta" para rellenar huecos de golpe.
- Motor: **Claude (API de Anthropic)**, recomendado por el control de tono, glosario y etiquetas; coste mínimo (céntimos al mes con el uso normal). Alternativa: DeepL. Hace falta **una clave en Railway** (`ANTHROPIC_API_KEY`); hasta que exista, el panel funciona igual y avisa de que la traducción automática está apagada.
- Aviso honesto: una traducción automática de textos de venta puede sonar "de robot". Por eso lo traducido se marca "revisar" y conviene que alguien nativo lea la biografía de Ricky y los destinos.
- Prueba con un traductor simulado (sin gastar nada): guarda en ES → DE/EN cambian; falla el traductor → no se pierde nada; etiquetas intactas; Deshacer.

## 3 · Móvil de verdad
Medido hoy a 390 px en las 11 páginas:
- **334 botones/enlaces por debajo de 44 px** (el mínimo cómodo para el dedo): enlaces del pie (22 px de alto), menú hamburguesa (21×28), cerrar menú (18×28), tallas de camisa (38×32), puntos de color (26×26), botones de idioma, cerrar aviso.
- **117 textos por debajo de 14 px** (11,5 px en las opciones de camisa; 12,5–13,8 px en etiquetas, notas y desplegables).
- Imágenes: el panorama de Choroní pesa 6,3 MB y varias pasan de 1 MB.

Qué se hace: toques de 44–48 px (sin agrandar el diseño: con relleno), texto base ≥ 16 px y secundario ≥ 14 px, revisión una por una de las 11 páginas en 360/390/768/1024 px (disposición de fotos, recortes, textos sobre fotos, botón de WhatsApp que no tape botones), y en alemán e inglés (textos más largos). Mismo medidor de hoy al final: meta 0 incumplimientos + capturas revisadas.

## 4 · SEO y GEO para Europa (DE/EN) y para los grandes LLM
- **Palabras clave** por idioma, pensadas para quien busca desde Austria/Alemania/Suiza (no traducción literal): "Karibik Urlaub Winter", "Venezuela Reise", "Kitesurfen Karibik", "Los Roques Reise"… y en inglés "Caribbean winter escape", "Venezuela adventure tour". Se contrastan con búsquedas reales; no uso herramientas de pago.
- **Títulos, descripciones, H1 y textos alternativos** por página e idioma con esa intención.
- **Datos estructurados**: agencia de viajes (zona: AT/DE/CH), sitio web, migas de pan, tours con precio (€ y US$), itinerario, Ricky como persona, preguntas frecuentes y perfiles sociales.
- **Para LLM**: ficha "Datos clave" visible en cada tour (días, ruta, precio, qué incluye, salida), preguntas frecuentes en los 3 idiomas escritas **solo con hechos que ya están en la web** (lo que no está —visados, seguridad, vuelos, fechas— no lo invento: va a `PENDIENTES.md` para Ricky), `llms.txt` y `llms-full.txt`, y `robots.txt` explícito para los rastreadores de IA.
- **Velocidad** (también es SEO): hoy no hay compresión (el HTML sale sin comprimir) ni caché larga en recursos; se activan, se reducen las fotos pesadas con tamaños adaptables y medidas fijas (menos saltos de página) y se precarga lo que se ve primero.
- **Medición**: Lighthouse antes/después (móvil) y validación de los datos estructurados.
- Límites honestos: nadie puede garantizar posición en Google ni que un LLM te cite. `llms.txt` es barato pero **no está demostrado** que influya. Lo que más mueve ambas cosas: contenido claro y verificable (lo que hago aquí) y menciones fuera de la web (perfil de empresa en Google, Tripadvisor, GetYourGuide, Instagram/YouTube, blogs de viajes) → lista en `PENDIENTES.md`. Search Console/Bing y `SITIO_URL` necesitan el dominio y tu cuenta.

## 5 · Respaldo completo + seguridad
**Respaldo** (hoy el código está en GitHub, pero los textos editados y las fotos subidas viven solo en Supabase):
- `scripts/respaldo-completo.js`: un zip con fecha con todos los textos (JSON y CSV), la tabla de fotos, las fotos de Storage, el código (paquete de git), `assets/` y `uploads/`, y la lista de variables de Railway (solo nombres, nunca valores).
- `scripts/restaurar.js` + `RESPALDO.md`: guía paso a paso para recuperar la web desde cero.
- **Automático**: cada día el servidor guarda una copia de textos y fotos en el almacén privado `respaldos` de Supabase (se conservan las últimas 30) y el panel tiene un botón "Descargar respaldo". Se prueba restaurar sobre la base simulada y comparar que queda idéntico.
- Una copia fuera de Railway/Supabase/GitHub la tienes que guardar tú (zip mensual en tu Drive): no puedo automatizarlo sin tus credenciales.

**Seguridad**:
- Cabeceras en toda la web (hoy solo las tiene el panel): HSTS, no-sniff, política de referencia, permisos, anti-iframe y una política de contenido que solo deja cargar lo conocido (fuentes, iconos, Supabase).
- `npm audit` y actualización de lo vulnerable; búsqueda de claves olvidadas en el código y en el historial.
- Retirar el CMS antiguo (`/api/*`, `cms_db.json`), apagado pero todavía en el código: menos superficie de ataque.
- Revisión de permisos de Supabase (lectura pública solo de lo necesario, almacén de fotos).
- Lo que solo puedes hacer tú: verificación en dos pasos en GitHub, Railway, Supabase y tu correo; proteger la rama `main`.

## Cierre
Todas las pruebas de siempre + nuevas (traducción, respaldo/restauración, SEO/datos estructurados/cabeceras/compresión, móvil) → `main` → esperar el despliegue → sincronizar Supabase (simulación primero) → crear almacén `respaldos` → verificación en producción → aviso "todo hecho" + `PENDIENTES.md`.

## Decisiones que necesito (si no dices nada, voy con lo marcado)
1. Motor de traducción: **Claude (recomendado)** o DeepL. Necesitas poner la clave en Railway; el resto se entrega listo aunque la clave llegue después.
2. Nombres: "Die Crew" / "The Crew" (**por defecto**).
3. ¿El respaldo diario automático en Supabase, sí? (**por defecto sí**; usa el plan de Supabase que ya tienes, ocupa poco).
