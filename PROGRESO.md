# PROGRESO — ejecución del plan de 5 puntos (aprobado: "sí" del dueño, 2026-12-04)

**ESTADO FINAL: los 6 pasos están hechos, subidos a `main` y verificados en producción. Lo que queda está en `PENDIENTES.md`.**

**Si esta sesión se corta:** en una sesión nueva, decir "continúa". Se lee este archivo y se retoma en el primer paso sin marcar. Todo lo marcado está commiteado y subido a la rama `claude/awesome-lamport-iq95ih`. `main` y Supabase solo se tocan en el CIERRE.

**Autorizado por el dueño:** subir a `main`; sincronizar Supabase de producción (incluye lo pendiente de la tanda anterior); crear el almacén privado `respaldos`. Al final: enlace para revisar en móvil, aviso "todo hecho" y `PENDIENTES.md`.

Enlace para revisar en móvil (producción): https://ricky-waterman-travel.up.railway.app  ·  `/de/`  ·  `/en/`

## Estado
- [x] 0. Plan aprobado y guardado (`PLAN-SIGUIENTE.md`)
- [x] 1. "La tripulación" (3 claves ES/DE/EN + nombre en panel) — HECHO (comprobado en el menú móvil)
- [x] 2. Móvil — HECHO: 334 → 0 toques < 44 px (ES/DE/EN a 390 px); texto < 14 px: 117 → 0 (quedan solo 8 textos del dibujo SVG de las camisas); párrafos de lectura ≥ 15–16 px; WhatsApp flotante más pequeño; aviso de idioma sin tapar el botón; menú móvil con scroll interno. Imágenes pesadas: se tratan en el paso 3 (velocidad).
- [x] 3. SEO/GEO + velocidad — HECHO (rama): Lighthouse móvil (antes → después): Inicio 69 → 90, Destinos 67 → 80, Roques 71 → 96, Ricky 95; SEO 100; buenas prácticas 96 → 100; peso 2,9 MB → 2,4 MB (Inicio) y 2,6 → 1,7 MB (Destinos). Fuentes e iconos propios (sin Google/Font Awesome), compresión brotli/gzip, caché larga, fotos pesadas reducidas (6,3 MB → 0,3 MB), favicon, imágenes 1200×630 para compartir, metadatos DE/EN con palabras clave, Datos clave + FAQ en 3 idiomas (Inicio, Destinos, Roques), JSON-LD (agencia, web, migas, viajes con precio, destinos, persona, FAQ), llms.txt / llms-full.txt, robots.txt con rastreadores de IA, sitemap con lastmod. Pruebas nuevas: `node scripts/probar-seo.js` (916 comprobaciones).
- [x] 4. Traducción automática en el panel — HECHO (rama): al guardar en un idioma se traducen los otros dos (Claude vía `ANTHROPIC_API_KEY`; sin clave el panel lo dice y guarda solo lo escrito). Interruptor «Traducir a los otros idiomas al guardar», «Deshacer la traducción», marca «por revisar» (solo en el navegador), «Traducir lo que falta» (solo rellena huecos). Se comprueban etiquetas, números, enlaces y largo; fallo = no se toca ese idioma + aviso. Tope 200/hora. Pruebas: `node scripts/probar-traduccion.js` (36) + recorrido completo con servidores falsos (66 API + 38 panel + 8 sin clave). **Pendiente del dueño: poner `ANTHROPIC_API_KEY` en Railway** (console.anthropic.com; cuesta céntimos).
- [x] 5. Respaldo + seguridad — HECHO (rama): cabeceras (CSP, HSTS…), arreglo de `/assets/..%2fserver.js` (leía archivos del servidor), CMS antiguo retirado, Docker sin privilegios; copia automática cada 6 h al almacén privado `respaldos` (30 últimas), pestaña Respaldo en el panel, descarga completa, `restaurar.js` (simulación/`--aplicar`), `respaldo-completo.js` (con código). Pruebas: `probar-seguridad.js` (213), `probar-respaldo.js` (81), panel 38, navegador 11 páginas × 3 idiomas × 2 tamaños sin violaciones. Ver `RESPALDO.md`.
- [x] 6. CIERRE — HECHO (2026-12-04): pruebas completas en verde → `main` (a228494) → desplegado en Railway → Supabase sincronizado (94 filas nuevas, 7 español + 20 alemán + 20 inglés de fábrica actualizados, 0 textos de Ricky pisados, 0 borrados; segunda pasada sin cambios; 836 = 836) → almacén privado `respaldos` creado solo y primera copia subida → producción verificada (37 + 25 comprobaciones, móvil emulado en 3 idiomas). Lo que queda: `PENDIENTES.md`.

## Notas para retomar
- Pruebas: `node scripts/probar-idiomas.js` (sin servidor). El resto de suites vive en el scratchpad de la sesión (puede no existir en una sesión nueva; en ese caso se recrean las comprobaciones que haga falta).
- Tras desplegar un cambio de textos existentes: sincronizar Supabase enseguida (SUPABASE-PASOS.md, paso 7). Si el sistema bloquea la escritura en producción, parar y pedir al dueño que diga "aplica".
- Medidor móvil: 334 toques < 44 px y 117 textos < 14 px a 390 px antes de empezar.
