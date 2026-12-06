const express = require('express');
const compression = require('compression');
const path = require('path');
const fs = require('fs');
const { render, claves, paginas } = require('./render');
const idiomas = require('./lib/idiomas');
const seo = require('./lib/seo');
const seguridad = require('./lib/seguridad');

const app = express();
const PORT = process.env.PORT || 3000;

/* Dirección pública de la web, para canonical, hreflang, sitemap e imagen al
   compartir (tienen que ser direcciones completas). En Railway se fija con la
   variable SITIO_URL (por ejemplo https://watermanexperiencetour.com) cuando
   el dominio definitivo esté apuntando aquí. Sin ella se usa el dominio por el
   que llegó la visita, pero solo si parece un dominio normal: la cabecera Host
   la controla quien hace la petición y no debe poder colarse en las páginas. */
const SITIO_URL = (process.env.SITIO_URL || '').trim().replace(/\/+$/, '');
const DOMINIO_RESPALDO = 'https://watermanexperiencetour.com';
function origenDe(req) {
    if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(SITIO_URL)) return SITIO_URL;
    const host = req.get('host') || '';
    if (/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return req.protocol + '://' + host;
    return DOMINIO_RESPALDO;
}

app.disable('x-powered-by');
// Compresión (gzip/brotli según el navegador) de HTML, CSS, JS, JSON y XML. Las
// fotos y los vídeos ya vienen comprimidos y el filtro por defecto no los toca.
app.use(compression());
// Detrás del proxy de Railway: sin esto req.ip sería siempre el del proxy (el
// límite de intentos del login bloquearía a todos a la vez) y req.secure
// siempre falso (la cookie del panel saldría sin Secure).
app.set('trust proxy', 1);
// Cabeceras de seguridad en todo lo que sale (el panel pone después la suya, más estricta).
app.use(seguridad.cabeceras);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

/* PANEL DE ADMINISTRACIÓN (Fase 2). Va ANTES del filtro de archivos públicos,
   que daría 404 a /admin. Si falta alguna variable de entorno, no se monta y
   /admin responde 404 como cualquier ruta inexistente. */
const panel = require('./lib/admin');
if (panel.activo) app.use('/admin', panel.router);

// Qué fotos cambió Ricky: se lee ya al arrancar, para que la primera visita tras
// un despliegue no vea un instante la foto antigua. Si Supabase falla, no pasa nada.
require('./lib/medios').recargar();

/* ============================ ARCHIVOS PÚBLICOS ============================
   Antes se servía __dirname entero, así que server.js, package.json,
   Dockerfile y las notas internas eran descargables por
   cualquiera. Ahora solo salen a internet las páginas y los assets. */

/* Página de error: la portada, en el idioma de la dirección pedida. Se sirve desde
   cualquier ruta, así que los enlaces y recursos van en absoluto. */
function paginaNoEncontrada(req) {
    return render('index', idiomas.idiomaDeRuta(req.path), { absoluto: true, sinCanonical: true, origen: origenDe(req) });
}

const EXT_RAIZ_PUBLICA = /\.(html|txt|xml|ico|webmanifest|png|svg|jpg|jpeg|webp)$/i;

app.use((req, res, next) => {
    // req.path de Express NO decodifica %2F a "/": una barra codificada
    // atraviesa este filtro como si fuera parte del nombre de archivo, y el
    // express.static del final del archivo SÍ la decodifica y baja a la
    // subcarpeta real. Se verificó contra el servidor real: sin decodificar
    // aquí, GET /material-cliente%2Farchivo.jpg servía el archivo (200); con
    // la barra sin codificar, GET /material-cliente/archivo.jpg daba 404
    // como se esperaba. Por eso se decodifica ANTES de decidir.
    let ruta;
    try {
        ruta = decodeURIComponent(req.path);
    } catch (err) {
        // Secuencia de escape inválida: no se intenta adivinar, se bloquea.
        return res.status(404).type('html').send(paginaNoEncontrada(req));
    }
    // Una ruta que, ya decodificada, trae "..", "." o barras repetidas no es una
    // dirección legítima: es un intento de salirse de la carpeta. Se vio que
    // /assets/..%2fserver.js pasaba el filtro por EMPEZAR por /assets/ y luego
    // express.static lo normalizaba a /server.js y lo servía (también con /de/…).
    // Se rechaza antes de mirar por dónde empieza. Lo mismo con NUL y "\".
    if (ruta.indexOf('\0') !== -1 || ruta.indexOf('\\') !== -1 || path.posix.normalize(ruta) !== ruta) {
        return res.status(404).type('html').send(paginaNoEncontrada(req));
    }
    if (ruta === '/') return next();
    if (/^\/(de|en|es)(\/|$)/.test(ruta)) return next();   // páginas por idioma (fase 3)
    if (ruta.startsWith('/assets/')) return next();
    // En la raíz solo se permiten extensiones públicas; nada de subcarpetas.
    const esRaiz = ruta.lastIndexOf('/') === 0;
    if (esRaiz && EXT_RAIZ_PUBLICA.test(ruta)) return next();
    return res.status(404).type('html').send(paginaNoEncontrada(req));
});

/* Las páginas se sirven desde plantillas (views/), no desde .html sueltos.
   Español: mismas URLs de siempre (/, /index.html, /destino-roques.html...).
   Alemán e inglés: lo mismo bajo /de/ y /en/. Ver lib/idiomas.js.

   Para un visitante normal esto rinde exactamente igual que siempre: sin
   sesión del panel, `admin` y `editar` quedan en false. Solo cambia algo
   cuando panel.sesionDe(req) encuentra una cookie de sesión válida —el
   editor visual, complemento de /admin (ver render.js)—, y en ese caso la
   respuesta es personal (lleva el estado de ESA sesión) y no se cachea. */
function servir(clave, idioma) {
    return function (req, res) {
        try {
            const sesion = panel.activo ? panel.sesionDe(req) : null;
            if (sesion) {
                res.set('Cache-Control', 'private, no-store');
                // El editor visual de fotos abre admin/recorte-embebido.html en un
                // <iframe> (mismo origen) para reusar recorte.js tal cual, sin
                // duplicar su CSS. La política pública prohíbe iframes
                // (frame-src 'none', ver lib/seguridad.js); se relaja a 'self'
                // SOLO en esta respuesta, que ya es personal (no se comparte).
                res.set('Content-Security-Policy', seguridad.politicaCsp(req.secure).replace("frame-src 'none'", "frame-src 'self'"));
            } else {
                // Siempre se revalida (ETag), pero sin volver a descargarla si no cambió.
                res.set('Cache-Control', 'public, max-age=0, must-revalidate');
            }
            const opciones = {
                origen: origenDe(req),
                admin: Boolean(sesion),
                editar: Boolean(sesion && req.query.editar === '1')
            };
            res.type('html').send(render(clave, idioma, opciones));
        } catch (err) {
            console.error('Error renderizando ' + clave + ' (' + idioma + '):', err);
            res.status(500).send('Error al generar la página');
        }
    };
}

claves.forEach(function (clave) {
    const rutas = clave === 'index' ? ['/', '/index.html'] : ['/' + clave + '.html'];
    app.get(rutas, servir(clave, idiomas.IDIOMA_RAIZ));
});

['de', 'en'].forEach(function (lang) {
    // /de  ->  /de/  (los enlaces relativos de un navegador lo necesitan con barra)
    app.get('/' + lang, function (req, res, next) {
        if (req.path.endsWith('/')) return next();
        res.redirect(301, '/' + lang + '/');
    });
    claves.forEach(function (clave) {
        const rutas = clave === 'index' ? ['/' + lang + '/', '/' + lang + '/index.html'] : ['/' + lang + '/' + clave + '.html'];
        app.get(rutas, servir(clave, lang));
    });
});

// /es/... no es una dirección propia: el español vive en la raíz. Se redirige para
// que no haya dos copias de cada página.
app.get(/^\/es(\/.*)?$/, function (req, res) {
    const resto = (req.path.replace(/^\/es/, '') || '/').replace(/^\/index\.html$/, '/');
    res.redirect(301, resto);
});

/* sitemap.xml y robots.txt se generan: con tres idiomas el sitemap tiene una
   entrada por página e idioma, cada una con sus alternativas (hreflang). Antes
   eran archivos fijos y se quedaban desactualizados. */
app.get('/sitemap.xml', function (req, res) {
    const origen = origenDe(req);
    const indexables = claves.filter(function (c) { return !/noindex/i.test(paginas[c].robots || ''); });
    const lastmod = seo.ultimaModificacion();
    const xml = [];
    xml.push('<?xml version="1.0" encoding="UTF-8"?>');
    xml.push('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">');
    indexables.forEach(function (clave) {
        idiomas.IDIOMAS.forEach(function (lang) {
            xml.push('  <url>');
            xml.push('    <loc>' + origen + idiomas.ruta(clave, lang) + '</loc>');
            xml.push('    <lastmod>' + lastmod + '</lastmod>');
            idiomas.IDIOMAS.forEach(function (otro) {
                xml.push('    <xhtml:link rel="alternate" hreflang="' + otro + '" href="' + origen + idiomas.ruta(clave, otro) + '"/>');
            });
            xml.push('    <xhtml:link rel="alternate" hreflang="x-default" href="' + origen + idiomas.ruta(clave, idiomas.IDIOMA_X_DEFAULT) + '"/>');
            xml.push('    <priority>' + (clave === 'index' ? '1.0' : '0.8') + '</priority>');
            xml.push('  </url>');
        });
    });
    xml.push('</urlset>');
    res.type('application/xml').send(xml.join('\n') + '\n');
});

app.get('/robots.txt', function (req, res) {
    let txt = '';
    try { txt = fs.readFileSync(path.join(__dirname, 'robots.txt'), 'utf8'); } catch (e) { txt = 'User-agent: *\nAllow: /\n'; }
    const linea = 'Sitemap: ' + origenDe(req) + '/sitemap.xml';
    txt = /^Sitemap:.*$/m.test(txt) ? txt.replace(/^Sitemap:.*$/m, linea) : txt.replace(/\s*$/, '\n\n' + linea + '\n');
    res.type('text/plain').send(txt);
});

/* llms.txt y llms-full.txt: resumen de la web para asistentes de IA (ChatGPT,
   Claude, Perplexity, Gemini…), generado desde los mismos textos de la web.
   Honestidad: es un formato propuesto, barato y sin coste, pero NO está probado
   que los buscadores o los modelos lo usen; no sustituye a una buena web. */
function servirTexto(generar) {
    return function (req, res) {
        try {
            res.set('Cache-Control', 'public, max-age=3600');
            res.type('text/plain; charset=utf-8').send(generar(origenDe(req), paginas));
        } catch (err) {
            console.error('Error generando texto para IA:', err);
            res.status(500).type('text').send('Error');
        }
    };
}
app.get('/llms.txt', servirTexto(seo.llmsTxt));
app.get('/llms-full.txt', servirTexto(seo.llmsFull));

/* Caché de recursos: lo que lleva ?v= en la dirección (CSS y JS) o es una fuente
   no cambia nunca bajo esa misma dirección, así que se guarda un año. El resto
   (fotos y vídeos, que conservan su nombre) 30 días. */
app.use('/assets', function (req, res, next) {
    if (req.query.v || /\.woff2$/i.test(req.path)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
    next();
}, express.static(path.join(__dirname, 'assets'), { maxAge: '30d' }));
app.use(express.static(__dirname, { maxAge: '0', etag: false, dotfiles: 'deny' }));

// Cualquier otra ruta devuelve la portada (404 suave para un sitio estático).
app.use((req, res) => {
    res.status(404).type('html').send(paginaNoEncontrada(req));
});

// Sin esto, un JSON mal formado en un POST hace que Express responda con el
// rastro interno del error (rutas de archivos del servidor) cuando NODE_ENV
// no es "production".
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const estado = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
    if (estado === 500) console.error('Error no controlado:', err);
    res.status(estado).type('text').send(estado === 500 ? 'Error del servidor' : 'Petición no válida');
});

app.listen(PORT, () => {
    console.log('================================================');
    console.log(`🚀 Waterman Experience en el puerto ${PORT}`);
    console.log(panel.activo
        ? '🛠️  Panel: activo en /admin'
        : `🛠️  Panel: apagado (faltan variables: ${panel.faltan.join(', ')})`);
    // Respaldo automático: cada 6 h guarda una copia en el almacén privado
    // `respaldos` de Supabase (solo si hubo cambios). Ver lib/respaldo.js.
    const respaldo = require('./lib/respaldo');
    console.log(respaldo.iniciarAutomatico()
        ? '💾 Respaldo automático: activo (cada 6 h, solo si hay cambios)'
        : '💾 Respaldo automático: apagado (faltan las claves de Supabase)');
    console.log('================================================');
});
