const express = require('express');
const multer = require('multer');
const compression = require('compression');
const path = require('path');
const fs = require('fs');
const { render, claves, paginas } = require('./render');
const idiomas = require('./lib/idiomas');
const seo = require('./lib/seo');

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

/* ---------------------------------------------------------------------------
   CMS: APAGADO salvo que se configure ADMIN_TOKEN.

   La interfaz del CMS (admin.html) ya no existe y ninguna página del sitio
   llama a /api/. Dejando los endpoints abiertos, cualquiera en internet podía
   sobrescribir la base de contenidos y subir archivos al servidor.

   Ahora la API solo responde si existe la variable de entorno ADMIN_TOKEN, y
   además exige esa misma clave en cada petición. Sin la variable, devuelve 503
   y el sitio funciona igual: es HTML estático.

   Para reactivarlo: definir ADMIN_TOKEN en Railway con una clave larga y
   aleatoria, y enviarla en la cabecera `x-admin-token`.
--------------------------------------------------------------------------- */
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const CMS_ACTIVO = ADMIN_TOKEN.length >= 20;

app.disable('x-powered-by');
// Compresión (gzip/brotli según el navegador) de HTML, CSS, JS, JSON y XML. Las
// fotos y los vídeos ya vienen comprimidos y el filtro por defecto no los toca.
app.use(compression());
// Detrás del proxy de Railway: sin esto req.ip sería siempre el del proxy (el
// límite de intentos del login bloquearía a todos a la vez) y req.secure
// siempre falso (la cookie del panel saldría sin Secure).
app.set('trust proxy', 1);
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

// Directorios
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE = path.join(DATA_DIR, 'cms_db.json');

for (const dir of [DATA_DIR, UPLOADS_DIR, BACKUPS_DIR]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}
if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({}, null, 2), 'utf8');
}

/* ============================ ARCHIVOS PÚBLICOS ============================
   Antes se servía __dirname entero, así que server.js, package.json,
   Dockerfile, data/cms_db.json y las notas internas eran descargables por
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
    if (ruta === '/') return next();
    if (/^\/(de|en|es)(\/|$)/.test(ruta)) return next();   // páginas por idioma (fase 3)
    if (ruta.startsWith('/api/')) return next();
    if (ruta.startsWith('/assets/') || ruta.startsWith('/uploads/')) return next();
    // En la raíz solo se permiten extensiones públicas; nada de subcarpetas.
    const esRaiz = ruta.lastIndexOf('/') === 0;
    if (esRaiz && EXT_RAIZ_PUBLICA.test(ruta)) return next();
    return res.status(404).type('html').send(paginaNoEncontrada(req));
});

/* Las páginas se sirven desde plantillas (views/), no desde .html sueltos.
   Español: mismas URLs de siempre (/, /index.html, /destino-roques.html...).
   Alemán e inglés: lo mismo bajo /de/ y /en/. Ver lib/idiomas.js. */
function servir(clave, idioma) {
    return function (req, res) {
        try {
            // Páginas: siempre se revalidan (ETag), pero sin volver a descargarlas si no cambiaron.
            res.set('Cache-Control', 'public, max-age=0, must-revalidate');
            res.type('html').send(render(clave, idioma, { origen: origenDe(req) }));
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

app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '90d', immutable: true }));
/* Caché de recursos: lo que lleva ?v= en la dirección (CSS y JS) o es una fuente
   no cambia nunca bajo esa misma dirección, así que se guarda un año. El resto
   (fotos y vídeos, que conservan su nombre) 30 días. */
app.use('/assets', function (req, res, next) {
    if (req.query.v || /\.woff2$/i.test(req.path)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
    next();
}, express.static(path.join(__dirname, 'assets'), { maxAge: '30d' }));
app.use(express.static(__dirname, { maxAge: '0', etag: false, dotfiles: 'deny' }));

/* ================================ LA API ================================= */

// Puerta única: si el CMS está apagado, nada de /api/ responde.
app.use('/api', (req, res, next) => {
    if (!CMS_ACTIVO) {
        return res.status(503).json({
            success: false,
            error: 'El CMS está desactivado. Configure ADMIN_TOKEN para habilitarlo.'
        });
    }
    const enviado = req.get('x-admin-token') || '';
    if (enviado.length !== ADMIN_TOKEN.length) {
        return res.status(401).json({ success: false, error: 'No autorizado' });
    }
    // Comparación en tiempo constante, para no filtrar la clave por tiempos.
    let diferencia = 0;
    for (let i = 0; i < ADMIN_TOKEN.length; i++) {
        diferencia |= ADMIN_TOKEN.charCodeAt(i) ^ enviado.charCodeAt(i);
    }
    if (diferencia !== 0) {
        return res.status(401).json({ success: false, error: 'No autorizado' });
    }
    next();
});

function crearRespaldo(motivo = 'manual') {
    try {
        if (!fs.existsSync(DB_FILE)) return null;
        const marca = new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').split('.')[0];
        const nombre = `backup_${marca}_${motivo}.json`;
        fs.writeFileSync(path.join(BACKUPS_DIR, nombre), fs.readFileSync(DB_FILE, 'utf8'), 'utf8');

        const respaldos = fs.readdirSync(BACKUPS_DIR)
            .filter(f => f.startsWith('backup_') && f.endsWith('.json'))
            .map(f => ({ name: f, time: fs.statSync(path.join(BACKUPS_DIR, f)).mtime.getTime() }))
            .sort((a, b) => b.time - a.time);
        respaldos.slice(2).forEach(b => {
            try { fs.unlinkSync(path.join(BACKUPS_DIR, b.name)); } catch (e) {}
        });
        return nombre;
    } catch (err) {
        console.error('Error creando respaldo:', err);
        return null;
    }
}

/* Subidas: antes se aceptaba cualquier archivo de hasta 500 MB, con la
   extensión que dijera el cliente. Se podía subir un .html y quedaba servido
   desde el mismo dominio, ejecutándose en el navegador de los visitantes. */
const TIPOS_PERMITIDOS = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'video/mp4': '.mp4',
    'application/pdf': '.pdf'
};

const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, UPLOADS_DIR),
        // La extensión sale del tipo declarado, nunca del nombre que envía el cliente.
        filename: (req, file, cb) => {
            const ext = TIPOS_PERMITIDOS[file.mimetype] || '.bin';
            cb(null, 'up-' + Date.now() + '-' + Math.round(Math.random() * 1e9) + ext);
        }
    }),
    limits: { fileSize: 25 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => {
        if (!TIPOS_PERMITIDOS[file.mimetype]) {
            return cb(new Error('Tipo de archivo no permitido: ' + file.mimetype));
        }
        cb(null, true);
    }
});

app.get('/api/cms', (req, res) => {
    try {
        res.json({ success: true, data: JSON.parse(fs.readFileSync(DB_FILE, 'utf8') || '{}') });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message, data: {} });
    }
});

app.post('/api/cms', (req, res) => {
    try {
        const respaldo = crearRespaldo('auto_save');
        fs.writeFileSync(DB_FILE, JSON.stringify(req.body || {}, null, 2), 'utf8');
        res.json({ success: true, message: 'Base de datos actualizada', backupCreated: respaldo });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/api/backups', (req, res) => {
    try {
        const files = fs.readdirSync(BACKUPS_DIR)
            .filter(f => f.startsWith('backup_') && f.endsWith('.json'))
            .map(f => {
                const st = fs.statSync(path.join(BACKUPS_DIR, f));
                return { filename: f, sizeKB: (st.size / 1024).toFixed(1), mtime: st.mtime.toISOString() };
            })
            .sort((a, b) => new Date(b.mtime) - new Date(a.mtime));
        res.json({ success: true, backups: files });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message, backups: [] });
    }
});

app.post('/api/backups/create', (req, res) => {
    const nombre = crearRespaldo('manual');
    if (!nombre) return res.status(500).json({ success: false, error: 'No se pudo crear la copia' });
    res.json({ success: true, message: 'Copia de seguridad creada', filename: nombre });
});

app.post('/api/backups/restore', (req, res) => {
    try {
        const { filename } = req.body || {};
        if (!filename) return res.status(400).json({ success: false, error: 'Falta el nombre de archivo' });
        const destino = path.join(BACKUPS_DIR, path.basename(filename));
        if (!fs.existsSync(destino)) return res.status(404).json({ success: false, error: 'Copia no encontrada' });

        crearRespaldo('pre_restore');
        const contenido = fs.readFileSync(destino, 'utf8');
        fs.writeFileSync(DB_FILE, contenido, 'utf8');
        res.json({ success: true, message: 'Base restaurada', data: JSON.parse(contenido || '{}') });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/backups/delete', (req, res) => {
    try {
        const { filename } = req.body || {};
        if (!filename) return res.status(400).json({ success: false, error: 'Falta el nombre de archivo' });
        const destino = path.join(BACKUPS_DIR, path.basename(filename));
        if (fs.existsSync(destino)) fs.unlinkSync(destino);
        res.json({ success: true, message: 'Copia eliminada' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/upload', (req, res) => {
    upload.single('file')(req, res, (err) => {
        if (err) return res.status(400).json({ success: false, error: err.message });
        if (!req.file) return res.status(400).json({ success: false, error: 'No se envió ningún archivo' });
        res.json({
            success: true,
            url: '/uploads/' + req.file.filename,
            filename: req.file.filename,
            size: req.file.size,
            mimetype: req.file.mimetype
        });
    });
});

app.get('/api/status', (req, res) => {
    let dbSize = 0, uploadsCount = 0, uploadsSizeMB = 0, backupsCount = 0;
    try {
        dbSize = (fs.statSync(DB_FILE).size / 1024).toFixed(1);
        const files = fs.readdirSync(UPLOADS_DIR);
        uploadsCount = files.length;
        let bytes = 0;
        files.forEach(f => { try { bytes += fs.statSync(path.join(UPLOADS_DIR, f)).size; } catch (e) {} });
        uploadsSizeMB = (bytes / 1024 / 1024).toFixed(1);
        backupsCount = fs.readdirSync(BACKUPS_DIR).filter(f => f.endsWith('.json')).length;
    } catch (e) {}
    res.json({ status: 'online', serverTime: new Date().toISOString(), dbSizeKB: dbSize, uploadsCount, uploadsSizeMB, backupsCount });
});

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
    console.log(`🔒 CMS: ${CMS_ACTIVO ? 'activo (protegido con ADMIN_TOKEN)' : 'desactivado — defina ADMIN_TOKEN para habilitarlo'}`);
    console.log('================================================');
});
