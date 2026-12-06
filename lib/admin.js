/* Panel de administración — Fase 2 del Plan V2.

   Ricky edita los TEXTOS de la web (en español, alemán e inglés). No toca el
   diseño, la estructura ni el CSS: un panel que lo permite todo es un panel
   con el que se rompe la web.

   Cómo se entra:
     1. Email y contraseña del usuario que se crea en Supabase (Authentication).
        El servidor los comprueba contra Supabase Auth y NO guarda ni la
        contraseña ni los tokens de Supabase.
     2. Solo entran los emails de ADMIN_EMAILS. Cualquier otro usuario de
        Supabase, aunque exista (el registro abierto es el valor por defecto),
        es rechazado aquí.
     3. Se entrega una cookie firmada (HttpOnly, SameSite=Strict, 8 h). La
        firma sale de la clave secreta del servidor: no hace falta otro secreto.

   Quién escribe en la base: solo este servidor, con la clave secreta. El
   navegador nunca habla con Supabase.

   Variables de entorno (Railway):
     SUPABASE_URL, SUPABASE_SERVICE_KEY   ya existen
     SUPABASE_ANON_KEY                    la clave pública, para comprobar el login
     ADMIN_EMAILS                         emails autorizados, separados por comas
   Si falta cualquiera, /admin no existe (404) y la web sigue igual. */
'use strict';
const crypto = require('crypto');
const path = require('path');
const express = require('express');
const contenido = require('./contenido');
const medios = require('./medios');
const rest = require('./supabase-rest');
const { sanitizar, seSanitiza, seQuitoMarcado } = require('./sanitizar');
const traductor = require('./traducir');
const respaldo = require('./respaldo');

const DIR_PANEL = path.join(__dirname, '..', 'admin');
const URL_SB = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const CLAVE_SB = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const CLAVE_PUBLICA = (process.env.SUPABASE_ANON_KEY || '').trim();
const EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);

const faltan = [];
if (!URL_SB) faltan.push('SUPABASE_URL');
if (!CLAVE_SB) faltan.push('SUPABASE_SERVICE_KEY');
if (!CLAVE_PUBLICA) faltan.push('SUPABASE_ANON_KEY');
if (EMAILS.length === 0) faltan.push('ADMIN_EMAILS');
const ACTIVO = faltan.length === 0;

// Código opcional para el botón de respaldo (variable RESPALDO_CLAVE en Railway).
// Nunca se escribe en el repositorio (es público) ni se devuelve al navegador.
const CLAVE_RESPALDO = (process.env.RESPALDO_CLAVE || '').trim();

const IDIOMAS_EDITABLES = ['es', 'de', 'en'];
const MAX_CARACTERES = 4000;

/* ------------------------------- la sesión ------------------------------- */
const COOKIE = 'wx_admin';
const DURACION_S = 8 * 60 * 60;
const LLAVE = crypto.createHmac('sha256', CLAVE_SB || 'sin-clave')
  .update('waterman-admin-sesion-v1').digest();

function firmaDe(carga) {
  return crypto.createHmac('sha256', LLAVE).update(carga).digest();
}

function crearSesion(email) {
  const carga = Buffer.from(JSON.stringify({
    e: email,
    x: Math.floor(Date.now() / 1000) + DURACION_S
  })).toString('base64url');
  return carga + '.' + firmaDe(carga).toString('base64url');
}

function leerSesion(req) {
  const cookies = (req.headers.cookie || '').split(';');
  const mia = cookies.map(function (c) { return c.trim(); })
    .find(function (c) { return c.startsWith(COOKIE + '='); });
  if (!mia) return null;
  const partes = mia.slice(COOKIE.length + 1).split('.');
  if (partes.length !== 2 || !partes[0] || !partes[1]) return null;

  const esperada = firmaDe(partes[0]);
  const recibida = Buffer.from(partes[1], 'base64url');
  if (recibida.length !== esperada.length || !crypto.timingSafeEqual(recibida, esperada)) return null;

  let datos;
  try {
    datos = JSON.parse(Buffer.from(partes[0], 'base64url').toString('utf8'));
  } catch (err) {
    return null;
  }
  if (!datos || typeof datos.e !== 'string' || !(datos.x > Date.now() / 1000)) return null;
  // Se vuelve a comprobar en cada petición: quitar un email de ADMIN_EMAILS
  // cierra su sesión al instante.
  if (EMAILS.indexOf(datos.e) === -1) return null;
  return { email: datos.e };
}

// Path=/ (no Path=/admin): el editor visual la necesita también FUERA de
// /admin, para resaltar los textos sobre la página real (ver server.js,
// servir(), y sesionDe() más abajo). Sigue sin ser legible por JavaScript
// (HttpOnly) ni reenviable desde otra web (SameSite=Strict); ensanchar el
// Path solo cambia a qué peticiones viaja, no debilita nada de lo anterior.
function ponerCookie(req, res, valor, segundos) {
  const partes = [COOKIE + '=' + valor, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=' + segundos];
  if (req.secure) partes.push('Secure');
  res.append('Set-Cookie', partes.join('; '));
}

/* ------------------------- límite de intentos de login ------------------------- */
const MAX_FALLOS = 8;
const VENTANA_MS = 15 * 60 * 1000;
const fallosPorIp = new Map();

function segundosBloqueado(ip) {
  const f = fallosPorIp.get(ip);
  if (!f) return 0;
  if (f.hasta <= Date.now()) { fallosPorIp.delete(ip); return 0; }
  return f.n >= MAX_FALLOS ? Math.ceil((f.hasta - Date.now()) / 1000) : 0;
}

function anotarFallo(ip) {
  const ahora = Date.now();
  let f = fallosPorIp.get(ip);
  if (!f || f.hasta <= ahora) f = { n: 0, hasta: ahora + VENTANA_MS };
  f.n++;
  fallosPorIp.set(ip, f);
  // La memoria no puede crecer sin límite con un ataque desde muchas IP.
  if (fallosPorIp.size > 2000) {
    fallosPorIp.forEach(function (v, k) { if (v.hasta <= ahora) fallosPorIp.delete(k); });
    while (fallosPorIp.size > 5000) fallosPorIp.delete(fallosPorIp.keys().next().value);
  }
}

/* ------------------------------- middlewares ------------------------------- */
// Las fotos cambiadas viven en Supabase Storage: el panel debe poder mostrarlas.
// blob: es para la vista previa de la foto que se está eligiendo, antes de subirla.
let ORIGEN_SB = '';
try { ORIGEN_SB = new URL(URL_SB).origin; } catch (err) { /* sin URL válida, el panel no se activa */ }

function cabecerasComunes(req, res, next) {
  res.set({
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: " + ORIGEN_SB + "; " +
      "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  });
  next();
}

/* Defensa contra CSRF además de SameSite=Strict: una web ajena no puede
   mandar este encabezado propio sin permiso (necesitaría un CORS que aquí
   nunca se concede). */
function exigirPeticionPropia(req, res, next) {
  if (req.get('x-admin') !== '1' || !req.is('application/json')) {
    return res.status(400).json({ error: 'Petición no válida' });
  }
  next();
}

/* Igual, para la subida de fotos: el cuerpo es la imagen, no JSON. La cabecera
   propia obliga a una petición CORS previa que nunca se concede. */
function exigirCabeceraPropia(req, res, next) {
  if (req.get('x-admin') !== '1') return res.status(400).json({ error: 'Petición no válida' });
  next();
}

function requerirSesion(req, res, next) {
  const sesion = leerSesion(req);
  if (!sesion) return res.status(401).json({ error: 'La sesión ha caducado. Vuelve a entrar.' });
  req.admin = sesion;
  next();
}

/* --------------------------------- rutas --------------------------------- */
const router = express.Router();
router.use(cabecerasComunes);

function enviarArchivo(nombre) {
  return function (req, res) {
    res.sendFile(path.join(DIR_PANEL, nombre), { cacheControl: false, dotfiles: 'deny' });
  };
}
// Con sesión, /admin abre por defecto el editor visual (la portada, en modo
// edición): es la forma principal de editar. La lista de campos de siempre
// sigue ahí como respaldo, con /admin?panel=1 (o el botón "Editar solo los
// textos" de la barra del editor visual, ver parciales/admin-barra.njk).
// Sin sesión, se sirve igual que siempre: el propio index.html decide
// mostrar el login (ve que /api/sesion no tiene nada).
router.get('/', function (req, res) {
  if (leerSesion(req) && req.query.panel !== '1') {
    return res.redirect('/?editar=1');
  }
  enviarArchivo('index.html')(req, res);
});
// Lista cerrada: solo estos archivos de la carpeta admin/ salen a internet.
['app.js', 'editor.js', 'recorte.js', 'fotos.js', 'app.css', 'recorte-embebido.js'].forEach(function (n) {
  router.get('/' + n, enviarArchivo(n));
});

// recorte-embebido.html es la ÚNICA página del panel pensada para abrirse en
// un <iframe> (la usa el editor visual de la web pública, para reusar
// recorte.js sin duplicar su CSS — ver ese archivo). cabecerasComunes ya puso
// frame-ancestors 'none' para todo /admin; aquí, y solo aquí, se relaja a
// 'self' para permitirlo.
router.get('/recorte-embebido.html', function (req, res) {
  res.set('Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: " + ORIGEN_SB + "; " +
    "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'");
  enviarArchivo('recorte-embebido.html')(req, res);
});

router.post('/api/login', exigirPeticionPropia, async function (req, res) {
  const ip = req.ip || 'desconocida';
  const espera = segundosBloqueado(ip);
  if (espera) {
    res.set('Retry-After', String(espera));
    return res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' });
  }

  const cuerpo = req.body || {};
  if (typeof cuerpo.email !== 'string' || typeof cuerpo.password !== 'string' ||
      !cuerpo.email || !cuerpo.password || cuerpo.email.length > 254 || cuerpo.password.length > 200) {
    return res.status(400).json({ error: 'Escribe tu email y tu contraseña.' });
  }

  let respuesta;
  try {
    respuesta = await rest.pedir(URL_SB + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: rest.cabeceras(CLAVE_PUBLICA, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ email: cuerpo.email.trim(), password: cuerpo.password })
    });
  } catch (err) {
    console.error('admin: Supabase Auth no responde:', err.message);
    return res.status(502).json({
      error: 'No se pudo contactar con el servicio de acceso. Si el proyecto de Supabase está en pausa, hay que reanudarlo.'
    });
  }

  // Un fallo de Supabase (429, 5xx) no es una contraseña mala: no se le dice
  // a Ricky que se equivocó ni se le cuenta como intento fallido.
  if (respuesta.status === 429 || respuesta.status >= 500) {
    return res.status(502).json({ error: 'El servicio de acceso no está disponible ahora mismo. Prueba en unos minutos.' });
  }

  let datos = null;
  try { datos = await respuesta.json(); } catch (err) { /* cuerpo no JSON */ }
  const correo = datos && datos.user && typeof datos.user.email === 'string'
    ? datos.user.email.trim().toLowerCase() : '';

  if (!respuesta.ok || !correo) {
    anotarFallo(ip);
    return res.status(401).json({ error: 'Email o contraseña incorrectos.' });
  }
  if (EMAILS.indexOf(correo) === -1) {
    // Credenciales válidas de un usuario que no es administrador. Misma
    // respuesta que una contraseña mala: no se revela quién está autorizado.
    anotarFallo(ip);
    console.error('admin: login de un usuario de Supabase que no está en ADMIN_EMAILS');
    return res.status(401).json({ error: 'Email o contraseña incorrectos.' });
  }

  // Con el registro abierto en Supabase (el valor por defecto), alguien podría
  // crear una cuenta con el email de Ricky ANTES de que Ricky exista. Esa
  // cuenta no tendría el email confirmado. Se exige confirmado.
  if (!(datos.user.email_confirmed_at || datos.user.confirmed_at)) {
    anotarFallo(ip);
    console.error('admin: login rechazado: el usuario de Supabase no tiene el email confirmado. ' +
      'Si es el de Ricky, márcalo como confirmado en Authentication → Users.');
    return res.status(401).json({ error: 'Email o contraseña incorrectos.' });
  }

  fallosPorIp.delete(ip);
  ponerCookie(req, res, crearSesion(correo), DURACION_S);
  res.json({ ok: true, email: correo });
});

router.post('/api/logout', exigirPeticionPropia, function (req, res) {
  ponerCookie(req, res, '', 0);
  res.json({ ok: true });
});

// Preguntar "¿hay sesión?" no es un error si la respuesta es no: devuelve 200
// con ok:false, para no llenar la consola del navegador de 401 en cada visita.
router.get('/api/sesion', function (req, res) {
  const sesion = leerSesion(req);
  res.json(sesion ? { ok: true, email: sesion.email } : { ok: false });
});

/* ------------------------- la traducción automática ------------------------- */
// Cada traducción cuesta unos céntimos (API de pago): un tope por hora evita que
// un fallo del navegador, un bucle o una sesión robada vacíen la cuenta.
const MAX_TRADUCCIONES_HORA = 200;
const traducciones = [];
function cupoTraduccion(n) {
  const ahora = Date.now();
  while (traducciones.length && ahora - traducciones[0] > 60 * 60 * 1000) traducciones.shift();
  if (traducciones.length + n > MAX_TRADUCCIONES_HORA) return false;
  for (let i = 0; i < n; i++) traducciones.push(ahora);
  return true;
}
const ORDEN_ORIGEN = ['es', 'en', 'de'];

/* Traduce `campos` (lo que se guarda) hacia los idiomas que no se tocaron.
   Modifica `campos` y `anterior` (lo que había, para poder deshacer) y devuelve
   el informe que se enseña en el panel. Nunca lanza: si algo falla, el idioma
   editado se guarda igual y el informe lo dice. */
async function traducirCampos(clave, entrada, campos, anterior) {
  const informe = { estado: 'nada', origen: '', idiomas: [], fallos: {}, motivo: '' };
  const html = seSanitiza(clave, entrada.tipo);
  const editados = IDIOMAS_EDITABLES.filter(function (i) {
    return Object.prototype.hasOwnProperty.call(campos, i) && campos[i] !== (entrada[i] || '') && String(campos[i]).trim();
  });
  const origen = ORDEN_ORIGEN.filter(function (i) { return editados.indexOf(i) !== -1; })[0];
  const destinos = IDIOMAS_EDITABLES.filter(function (i) { return !Object.prototype.hasOwnProperty.call(campos, i); });
  if (!origen || destinos.length === 0) return informe;
  informe.origen = origen;

  if (!traductor.disponible()) {
    informe.estado = 'sin-traductor';
    informe.motivo = traductor.motivoNoDisponible();
    return informe;
  }
  if (!cupoTraduccion(1)) {
    informe.estado = 'limite';
    informe.motivo = 'Se llegó al máximo de traducciones automáticas por hora. Se guardó el texto; el resto de idiomas queda como estaba.';
    return informe;
  }

  let r;
  try {
    r = await traductor.traducir({ origen: origen, texto: campos[origen], destinos: destinos, html: html });
  } catch (err) {
    informe.estado = 'fallo';
    informe.motivo = err.motivo || err.message;
    return informe;
  }
  destinos.forEach(function (d) {
    if (typeof r.valores[d] !== 'string') return;
    let v = r.valores[d];
    if (html) v = sanitizar(v);
    if (v.length > MAX_CARACTERES || !v.trim()) { r.fallos[d] = 'La traducción salió demasiado larga.'; return; }
    anterior[d] = entrada[d] || '';
    campos[d] = v;
    informe.idiomas.push(d);
  });
  informe.fallos = r.fallos;
  informe.estado = informe.idiomas.length === 0 ? 'fallo' : (Object.keys(r.fallos).length ? 'parcial' : 'hecha');
  if (informe.estado === 'fallo') informe.motivo = 'No se pudo traducir: ' + Object.keys(r.fallos).map(function (d) { return r.fallos[d]; })[0];
  return informe;
}

router.get('/api/contenido', requerirSesion, async function (req, res) {
  await contenido.recargar();
  if (!contenido.lecturaAlDia()) {
    return res.status(503).json({
      error: 'No se pudo leer la base de datos, así que ahora no es seguro editar: se podrían pisar textos más nuevos. Si el proyecto de Supabase está en pausa, hay que reanudarlo.'
    });
  }
  const todo = contenido.todo();
  const filas = Object.keys(todo).map(function (clave) {
    const e = todo[clave];
    return {
      clave: clave,
      seccion: e.seccion || 'otros · sin sección',
      html: seSanitiza(clave, e.tipo),
      es: e.es || '',
      de: e.de || '',
      en: e.en || ''
    };
  });
  res.json({ ok: true, email: req.admin.email, filas: filas, traductor: { disponible: traductor.disponible(), motivo: traductor.motivoNoDisponible() } });
});

router.put('/api/contenido/:clave', requerirSesion, exigirPeticionPropia, async function (req, res) {
  const clave = req.params.clave;
  const entrada = contenido.todo()[clave];
  if (!entrada) return res.status(404).json({ error: 'Ese texto no existe.' });

  const cuerpo = req.body || {};
  const campos = {};
  let ajustado = false;

  for (let i = 0; i < IDIOMAS_EDITABLES.length; i++) {
    const idioma = IDIOMAS_EDITABLES[i];
    if (!Object.prototype.hasOwnProperty.call(cuerpo, idioma)) continue;
    if (typeof cuerpo[idioma] !== 'string') return res.status(400).json({ error: 'Texto no válido.' });

    // Se quitan los caracteres de control (un NUL rompe Postgres) y se
    // normalizan los saltos de línea.
    let valor = cuerpo[idioma].replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
    if (valor.length > MAX_CARACTERES) {
      return res.status(400).json({ error: 'Texto demasiado largo (máximo ' + MAX_CARACTERES + ' caracteres).' });
    }
    if (seSanitiza(clave, entrada.tipo)) {
      const limpio = sanitizar(valor);
      if (seQuitoMarcado(valor, limpio)) ajustado = true;
      valor = limpio;
    }
    campos[idioma] = valor;
  }

  if (Object.keys(campos).length === 0) return res.status(400).json({ error: 'No hay nada que guardar.' });
  // El español es la base y el respaldo de los otros dos idiomas: vacío no.
  if (Object.prototype.hasOwnProperty.call(campos, 'es') && !campos.es.trim()) {
    return res.status(400).json({ error: 'El español no puede quedar vacío: es el texto de respaldo de los otros idiomas.' });
  }

  // Traducción automática (solo si el panel la pidió): los idiomas que no se
  // tocaron se rellenan desde el que sí. Va ANTES de guardar para hacerlo todo
  // en una sola escritura.
  const anterior = {};
  let traduccion = { estado: 'nada', origen: '', idiomas: [], fallos: {}, motivo: '' };
  if (cuerpo.traducir === true) traduccion = await traducirCampos(clave, entrada, campos, anterior);

  try {
    await contenido.guardar(clave, campos);
  } catch (err) {
    console.error('admin: no se pudo guardar "' + clave + '":', err.message);
    if (err.status === 404 || (err.cuerpo || '').indexOf('42P01') !== -1) {
      return res.status(502).json({ error: 'La base no tiene la tabla de contenido. Falta ejecutar el SQL de supabase/01-esquema.sql.' });
    }
    if (err.status === 401 || err.status === 403) {
      return res.status(502).json({ error: 'Supabase rechazó la clave del servidor. Revisa SUPABASE_SERVICE_KEY en Railway.' });
    }
    return res.status(502).json({ error: 'No se pudo guardar. Prueba de nuevo en un momento.' });
  }

  traduccion.anterior = anterior;
  res.json({ ok: true, valores: campos, ajustado: ajustado, traduccion: traduccion });
});

/* "Traducir lo que falta": rellena SOLO los huecos (alemán o inglés vacíos) desde
   el español, de pocos en pocos para que cada petición sea corta. No pisa nada
   que ya esté escrito, así que no hace falta "deshacer". El panel la llama en
   bucle hasta que `quedan` sea 0. */
function huecos(todo) {
  return Object.keys(todo).filter(function (clave) {
    const e = todo[clave];
    return String(e.es || '').trim() && (!String(e.de || '').trim() || !String(e.en || '').trim());
  });
}

router.post('/api/traducir-faltantes', requerirSesion, exigirPeticionPropia, async function (req, res) {
  await contenido.recargar();
  if (!contenido.lecturaAlDia()) {
    return res.status(503).json({ error: 'No se pudo leer la base de datos, así que ahora no es seguro editar.' });
  }
  if (!traductor.disponible()) return res.status(409).json({ error: traductor.motivoNoDisponible() });

  const cuerpo = req.body || {};
  const limite = Math.max(1, Math.min(10, Number(cuerpo.limite) || 5));
  // Los textos que ya fallaron en esta tanda no se reintentan: se saltan.
  const omitir = Array.isArray(cuerpo.omitir) ? cuerpo.omitir.slice(0, 1000).map(String) : [];
  const todo = contenido.todo();
  const lista = huecos(todo).filter(function (c) { return omitir.indexOf(c) === -1; });
  const lote = lista.slice(0, limite);
  const hechas = [], fallos = [];

  for (let i = 0; i < lote.length; i++) {
    const clave = lote[i];
    const e = todo[clave];
    const html = seSanitiza(clave, e.tipo);
    const destinos = ['de', 'en'].filter(function (d) { return !String(e[d] || '').trim(); });
    if (!cupoTraduccion(1)) { fallos.push({ clave: clave, motivo: 'Se llegó al máximo de traducciones por hora.' }); break; }
    try {
      const r = await traductor.traducir({ origen: 'es', texto: e.es, destinos: destinos, html: html });
      const campos = {};
      destinos.forEach(function (d) {
        if (typeof r.valores[d] !== 'string') return;
        const v = html ? sanitizar(r.valores[d]) : r.valores[d];
        if (v.trim() && v.length <= MAX_CARACTERES) campos[d] = v;
      });
      if (Object.keys(campos).length === 0) {
        fallos.push({ clave: clave, motivo: Object.keys(r.fallos).map(function (d) { return r.fallos[d]; })[0] || 'No se pudo traducir.' });
        continue;
      }
      await contenido.guardar(clave, campos);
      hechas.push({ clave: clave, valores: campos, parcial: Object.keys(r.fallos).length > 0 });
    } catch (err) {
      fallos.push({ clave: clave, motivo: err.motivo || 'No se pudo guardar.' });
      if (!err.motivo) console.error('admin: traducir-faltantes "' + clave + '":', err.message);
      else break; // si el traductor se cae del todo, no se insiste con el resto
    }
  }
  const fallidas = fallos.map(function (f) { return f.clave; });
  const quedan = huecos(contenido.todo()).filter(function (c) { return omitir.indexOf(c) === -1 && fallidas.indexOf(c) === -1; }).length;
  res.json({ ok: true, hechas: hechas, fallos: fallos, quedan: quedan });
});

/* --------------------------------- las fotos --------------------------------- */
router.get('/api/medios', requerirSesion, async function (req, res) {
  await medios.recargar();
  const todo = contenido.todo();
  const fotos = medios.lista().map(function (f) {
    const alt = f.altClave && todo[f.altClave] ? todo[f.altClave].es || '' : '';
    return Object.assign({}, f, { alt: alt });
  });
  res.json({
    ok: true,
    fotos: fotos,
    maxMb: Math.round(medios.MAX_BYTES / 1024 / 1024),
    aviso: medios.lecturaAlDia() ? '' :
      'No se pudo comprobar qué fotos están cambiadas. Si es la primera vez, falta ejecutar el SQL de supabase/01-esquema.sql.'
  });
});

function textoErrorFoto(err) {
  if (err.codigo === 'RUTA') return [404, 'Esa foto no existe.'];
  if (err.codigo === 'TIPO') return [415, 'Ese archivo no es una imagen válida. Usa JPG, PNG o WebP.'];
  if (err.status === 404 || (err.cuerpo || '').indexOf('42P01') !== -1) {
    return [502, 'Falta la tabla de fotos en Supabase. Hay que ejecutar el SQL de supabase/01-esquema.sql.'];
  }
  if (err.status === 401 || err.status === 403) {
    return [502, 'Supabase rechazó la clave del servidor. Revisa SUPABASE_SERVICE_KEY en Railway.'];
  }
  return [502, 'No se pudo completar. Prueba de nuevo en un momento.'];
}

router.put('/api/medios', requerirSesion, exigirCabeceraPropia,
  express.raw({ type: function () { return true; }, limit: medios.MAX_BYTES }),
  async function (req, res) {
    const ruta = String(req.query.ruta || '');
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ error: 'No llegó ninguna foto.' });
    }
    try {
      const r = await medios.subir(ruta, req.body);
      res.json({ ok: true, vista: r.url });
    } catch (err) {
      console.error('admin: no se pudo subir la foto "' + ruta + '":', err.message);
      const e = textoErrorFoto(err);
      res.status(e[0]).json({ error: e[1] });
    }
  });

router.delete('/api/medios', requerirSesion, exigirCabeceraPropia, async function (req, res) {
  const ruta = String(req.query.ruta || '');
  try {
    await medios.restaurar(ruta);
    res.json({ ok: true, vista: '/' + ruta });
  } catch (err) {
    console.error('admin: no se pudo restaurar la foto "' + ruta + '":', err.message);
    const e = textoErrorFoto(err);
    res.status(e[0]).json({ error: e[1] });
  }
});

/* ------------------------------- el respaldo ------------------------------- */
/* Con RESPALDO_CLAVE definida, crear y descargar copias exigen ese código además
   de la sesión. Un código corto se adivina fácil, así que el límite es duro y
   GLOBAL (no por conexión, para que no se evite repartiendo los intentos):
   5 fallos en 15 minutos bloquean todos los intentos hasta que pase la ventana. */
const MAX_FALLOS_CLAVE = 5;
const fallosClave = { n: 0, hasta: 0 };

function iguales(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

function exigirClaveRespaldo(req, res, next) {
  if (!CLAVE_RESPALDO) return next();
  const ahora = Date.now();
  if (fallosClave.hasta <= ahora) { fallosClave.n = 0; fallosClave.hasta = 0; }
  if (fallosClave.n >= MAX_FALLOS_CLAVE) {
    const min = Math.max(1, Math.ceil((fallosClave.hasta - ahora) / 60000));
    return res.status(429).json({ error: 'Demasiados intentos con el código del respaldo. Espera ' + min + ' minuto' + (min === 1 ? '' : 's') + ' y vuelve a probar.', codigo: 'CLAVE_BLOQUEADA' });
  }
  if (!iguales(req.get('x-respaldo-clave') || '', CLAVE_RESPALDO)) {
    if (fallosClave.n === 0) fallosClave.hasta = ahora + 15 * 60 * 1000;
    fallosClave.n++;
    console.error('admin: código de respaldo incorrecto (' + fallosClave.n + '/' + MAX_FALLOS_CLAVE + ')');
    const quedan = MAX_FALLOS_CLAVE - fallosClave.n;
    return res.status(403).json({
      error: 'El código del respaldo no es correcto.' + (quedan > 0 ? ' Te quedan ' + quedan + ' intento' + (quedan === 1 ? '' : 's') + '.' : ' Se bloquea 15 minutos.'),
      codigo: 'CLAVE'
    });
  }
  fallosClave.n = 0; fallosClave.hasta = 0;
  next();
}

function textoErrorRespaldo(err) {
  if (err.codigo === 'PUBLICO') return [409, err.motivo];
  if (err.motivo) return [502, err.motivo];
  if (err.status === 401 || err.status === 403) return [502, 'Supabase rechazó la clave del servidor. Revisa SUPABASE_SERVICE_KEY en Railway.'];
  if (/^Supabase respondió/.test(err.message || '')) return [502, 'Supabase respondió con un error. Prueba de nuevo en un momento.'];
  return [502, 'No hay conexión con Supabase. Prueba de nuevo en un momento.'];
}

router.get('/api/respaldo', requerirSesion, async function (req, res) {
  res.json(Object.assign({ ok: true, pideClave: Boolean(CLAVE_RESPALDO) }, await respaldo.estado()));
});

router.post('/api/respaldo/crear', requerirSesion, exigirPeticionPropia, exigirClaveRespaldo, async function (req, res) {
  try {
    const r = await respaldo.crearNube();
    res.json({ ok: true, resultado: r });
  } catch (err) {
    console.error('admin: no se pudo crear el respaldo:', err.message);
    const e = textoErrorRespaldo(err);
    res.status(e[0]).json({ error: e[1] });
  }
});

/* La copia completa para guardar en tu propio ordenador. Es un GET normal (el
   navegador lo baja como archivo): la cookie es SameSite=Strict, así que otra
   web no puede pedirlo en tu nombre. Solo uno a la vez y con tope por hora. */
let descargando = false;
const descargasHora = [];
router.get('/api/respaldo/descargar', requerirSesion, exigirCabeceraPropia, exigirClaveRespaldo, async function (req, res) {
  const ahora = Date.now();
  while (descargasHora.length && descargasHora[0] < ahora - 3600 * 1000) descargasHora.shift();
  if (descargando) return res.status(429).json({ error: 'Ya se está preparando una copia. Espera un momento.' });
  if (descargasHora.length >= 12) return res.status(429).json({ error: 'Demasiadas copias en la última hora. Prueba más tarde.' });
  descargando = true;
  descargasHora.push(ahora);
  try {
    const r = await respaldo.descargable();
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="' + r.nombre + '"',
      'Content-Length': String(r.buffer.length)
    });
    res.end(r.buffer);
  } catch (err) {
    console.error('admin: no se pudo preparar la descarga del respaldo:', err.message);
    const e = textoErrorRespaldo(err);
    res.status(e[0]).json({ error: e[1] });
  } finally {
    descargando = false;
  }
});

router.use('/api', function (req, res) {
  res.status(404).json({ error: 'No existe' });
});

// Errores de las rutas de arriba, siempre en JSON (el panel los lee así).
router.use(function (err, req, res, next) {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'La foto pesa demasiado (máximo ' + Math.round(medios.MAX_BYTES / 1024 / 1024) + ' MB).' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Petición no válida' });
  }
  console.error('admin: error inesperado:', err && err.message);
  res.status(500).json({ error: 'Error inesperado del servidor.' });
});

module.exports = {
  router: router,
  activo: ACTIVO,
  faltan: faltan,
  // Para que server.js sepa, en las páginas normales (no solo en /admin), si
  // quien pide la página ya inició sesión — y entonces mostrar ahí mismo el
  // editor visual. Es la misma verificación de siempre (firma + ADMIN_EMAILS
  // vigente), reutilizada tal cual.
  sesionDe: leerSesion
};
