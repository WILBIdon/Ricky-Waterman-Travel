# Waterman Experience Tour — Resumen ejecutivo

**Fecha:** 2026-11-30
**Para qué sirve:** que alguien (o una IA) que llega de cero entienda en 5 minutos qué es el proyecto, cómo se creó, cómo está conectado y en qué punto está.

---

## 1. Qué es

Web de turismo de aventura de **Ricky Waterman (Ricardo Parada, Viena)**. Vende un **tour de 15 días por el Caribe venezolano** con deportes acuáticos (kitesurf, windsurf, wingfoil, surf, buceo).

- **Ruta:** Choroní (4 días) → Margarita (5) → Isla de Coche (6). Los Roques (10 días) como experiencia aparte. Canaima / Salto Ángel como "Próximamente".
- **Objetivo único de la web:** que el visitante escriba por **WhatsApp** (+43 677 64216757) para reservar.
- **Mercado real:** clientes europeos (Austria/Alemania). La web hoy está **100 % en español**.
- **8 páginas:** home, Ricky, tripulación, tienda de camisas, y 4 destinos (Choroní, Margarita, Coche, Roques).

## 2. Cómo se creó (historia corta)

| Cuándo | Qué pasó |
|---|---|
| Ago-sep 2026 | Primera versión (v2.0): web con un panel CMS propio, sobre Los Roques. 50 commits en total hasta hoy |
| Nov 2026 | Se rehízo como web de 6 páginas HTML escritas a mano (Choroní/Margarita/Coche). El CMS viejo quedó huérfano |
| 11 nov | 4 tareas: Los Roques, Surf, Casa Ricky, tienda de camisas. WhatsApp real. Marca de verde a azul. Foto real de Ricky (la anterior era de IA) |
| 12 nov | Material del cliente (146 archivos, 624 MB): itinerario real, Canaima, fotos reales, logo móvil, video ligero. **Cierre de un hueco de seguridad:** el CMS viejo permitía sobrescribir contenido y subir archivos ejecutables desde internet |
| 12-14 nov | **Plan V2** (alemán primero + panel + Supabase). **Fase 0:** cabecera y pie dejan de estar copiados en 8 archivos (plantillas Nunjucks). **Fase 1:** los 565 textos salen del HTML a `data/contenido.json` |
| 14-15 nov | Revisión adversarial: 4 fallos reales corregidos (fuga de archivos por `%2F`, política de escritura de Supabase abierta, test de seguridad falso, caché de contenido). Publicado en producción. Soporte de las claves nuevas de Supabase (`sb_publishable_` / `sb_secret_`) |
| 27 nov | Correcciones de contenido (Roques, Coche, Choroní, tagline). Último commit: `4f1ad1e` |

## 3. Cómo está conectado

```
GitHub  WILBIdon/Ricky-Waterman-Travel  (rama main)
   │   git push = publicar
   ▼
Railway  (auto-deploy, Dockerfile node:18-alpine → npm ci → node server.js)
   │   https://ricky-waterman-travel.up.railway.app
   ▼
Express + Nunjucks  ──►  lib/contenido.js
                              │  caché 60 s
                              ├─► Supabase (REST, clave secret solo en servidor)
                              │     proyecto zkitgkcrhrnpmajshvdz · Irlanda (eu-west-1) · plan Free
                              └─► data/contenido.json  (respaldo SIEMPRE en memoria)
```

- **Si Supabase falla, está pausado o no está configurado, la web no se cae:** sirve los textos del JSON del repo. Probado con claves falsas.
- Falta un idioma → cae al español. Falta una clave → vacío en producción.
- **Seguridad del servidor:** solo salen a internet las páginas y `assets/`/`uploads/`. La API del CMS viejo está apagada salvo que exista `ADMIN_TOKEN` (≥ 20 caracteres). `data/`, `lib/`, `scripts/`, `supabase/` dan 404.
- **Claves:** la `secret` solo en Railway y en `.env` local (`.gitignore`). Nunca en el repo ni en chat.
- `main`, la rama de trabajo y `origin/main` están **en el mismo commit** (`4f1ad1e`): no hay nada sin publicar en el repo.

## 4. Cómo está hoy

### Funcionando
- Las 8 páginas en producción, con itinerario real, fotos reales, marca azul, responsive, video ligero en móvil.
- Contenido separado del diseño (565 textos con columnas `es` / `de` / `en`).
- Servidor endurecido y revisado.

### Supabase: conectado a medias
Último estado conocido (tus capturas del 27-28 nov):

| Pieza | Estado |
|---|---|
| Proyecto Supabase | Reanudado, **Healthy**. Había estado **pausado** (plan Free se pausa por inactividad) |
| Esquema SQL (`supabase/01-esquema.sql`) | **No ejecutado** ("No migrations") → no hay tablas |
| Los 565 textos en la base | **No sembrados** |
| Variables en Railway | `SUPABASE_URL` y `SUPABASE_SERVICE_KEY` puestas; **faltaba pulsar Deploy** |
| `.env` local con las 2 claves | No verificable desde aquí |

**Consecuencia práctica:** hoy la web lee **solo del JSON del repo**. Supabase no aporta nada visible hasta que se ejecute el SQL y se siembre.

### No existe todavía
- **El panel `/admin`** (Fase 2). No hay ruta, ni vista, ni login. Ricky no puede editar nada sin tocar código.
- **Alemán e inglés** (Fase 3). Las columnas `de` y `en` están vacías.
- **Fotos en Supabase Storage** (Fase 4). Siguen en `assets/` y `uploads/`.
- **Dominio propio.** `rickywaterman.com` y `watermanexperiencetour.com` no existen; el sitio vive en la URL de Railway. `sitemap.xml` y `robots.txt` apuntan a un dominio inexistente.

## 5. Riesgos, sin adornos

1. **Railway mostraba "subscription past due".** Si no se paga, suspenden el servicio y **la web se cae**. Es lo primero a resolver.
2. **Supabase Free se pausa por inactividad.** Mientras esté pausado, el panel futuro no podría guardar. La web seguiría con el respaldo, pero sin contenido editable. Antes de lanzar el panel conviene decidir si se paga Pro.
3. **Traducción al alemán:** son ~9.200 palabras. La bio de Ricky y los textos de destino (~2.000 palabras) necesitan **traductor nativo**; la traducción automática ahí resta credibilidad justo donde se vende.
4. **Deuda de seguridad al llegar el panel:** 81 de las 565 claves son HTML insertado con `| safe`. Hay que sanear al guardar, o quien entre al panel podrá inyectar un `<script>`.
5. **RGPD:** toda la web empuja a WhatsApp. En la UE puede ser un problema. Decisión legal de Ricky; que lo revise un asesor austriaco.

## 6. Pendientes del cliente (Ricky)

| Qué | Por qué importa |
|---|---|
| **Fotos de Margarita** (Playa El Agua, Parguito, Juan Griego, El Yaque) | Único destino sin ninguna foto real; hoy hay una de banco de imágenes |
| **Dominio definitivo** | Sin él Google no indexa bien y no se pueden hacer URLs por idioma ni `hreflang` |
| **Precios** (tour y camisas) | Las cotizaciones del docx dicen "no publicar como garantizadas" |
| **Decisión WhatsApp / formulario con consentimiento** | RGPD |
| **Caracas:** ¿noche a la llegada o al regreso? | Para armar el itinerario |
| Foto real de la Casa; fotos de Coche; originales de las fotos de César | Hoy hay relleno o fotos comprimidas por WhatsApp |

## 7. Siguiente paso, en orden

1. **Pagar Railway** (si no, lo demás no sirve).
2. **Deploy** en Railway para aplicar las variables de Supabase.
3. **Supabase → SQL Editor:** pegar `supabase/01-esquema.sql` → Run.
4. **`.env` local** con las dos claves → `npm run supabase:probar` → `npm run supabase:sembrar` (565/565).
5. **Fase 2:** activar Authentication en Supabase, crear el usuario de Ricky, construir `/admin` (editar contenido, no diseño) y sanear el HTML al guardar.
6. **Fase 3:** rutas `/de/ /en/ /es/`, `hreflang`, traducciones. Necesita dominio y traductor.
7. **Fase 4:** fotos a Storage.

## 8. Dónde mirar

| Archivo | Para qué |
|---|---|
| `AVANCES.md` | Diario detallado de cada sesión (es el más al día) |
| `PLAN-V2-MULTIIDIOMA.md` | Plan de las fases 0-4 y por qué esta arquitectura |
| `PLAN.md` | Lista de tareas del cliente y fallos conocidos |
| `SUPABASE-PASOS.md` | Los 5 pasos para conectar Supabase |
| `PARA-RICKY.md` | Mensaje listo para mandarle a Ricky con lo que falta |
| `ESTRUCTURA-WEB.md` | **Desactualizado** (habla de 6 páginas y del CMS viejo como si siguiera ahí). Úsalo solo como contexto histórico |

**Comandos útiles:** `npm start` (local, puerto 3000) · `npm run supabase:probar` · `npm run supabase:sembrar:simular` · `npm run supabase:sembrar`
