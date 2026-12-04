/* Las fotos de la web. Fase 4 del Plan V2 (versión sin tocar el diseño).

   Cómo funciona, en una frase: la web sigue pidiendo `assets/roques-g1.webp`
   en sus plantillas; si Ricky cambió esa foto en el panel, al servir la página
   se sustituye ESA ruta por la dirección de la foto nueva, guardada en
   Supabase Storage. Si no cambió nada, o Supabase no responde, la web sirve
   las fotos del repo como siempre: nunca queda una foto rota por culpa de un
   servicio externo.

   Qué fotos se pueden cambiar: solo las que aparecen en las plantillas
   (views/). Se leen de ahí, igual que lib/sanitizar.js lee de ellas qué textos
   van sin escapar: si mañana se añade una foto a una plantilla, el panel la
   ofrece sola, sin lista que mantener. Lo que NO se puede cambiar desde aquí
   (porque no sale de una plantilla): las dos imágenes que cita el CSS, los
   vídeos y las fotos que pinta el JavaScript de la tienda.

   Dónde se guarda:
     - El archivo: bucket público `medios` de Supabase Storage, con la MISMA
       ruta que la foto original (assets/roques-g1.webp). Cambiarla otra vez la
       pisa; no se acumulan versiones viejas.
     - El hecho de que está cambiada: tabla `medios` (ruta + fecha `subido`).
       La fecha sirve de versión (?v=…) para que el navegador y la CDN no
       enseñen la foto vieja.
     Las descripciones (alt) NO se guardan aquí: ya son textos del panel, en los
     tres idiomas. */
'use strict';
const fs = require('fs');
const path = require('path');
const rest = require('./supabase-rest');

const DIR_VISTAS = path.join(__dirname, '..', 'views');
const URL_SB = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const CLAVE_SB = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const haySupabase = Boolean(URL_SB && CLAVE_SB);

const BUCKET = 'medios';
const MAX_BYTES = 8 * 1024 * 1024;
const TTL_MS = 60 * 1000;

const PAGINAS = {
  'index': 'Inicio',
  'ricky': 'Sobre Ricky',
  'tripulacion': 'Tripulación',
  'tienda': 'Tienda',
  'destino-choroni': 'Choroní',
  'destino-margarita': 'Margarita',
  'destino-coche': 'Isla de Coche',
  'destino-roques': 'Los Roques',
  'comun': 'Menú y pie de página'
};

/* ------------------------------ el inventario ------------------------------ */
const EXT = '(?:webp|png|jpe?g|gif|avif)';
const RE_IMG = /<img\b[^>]*>/gi;
const RE_ATRIBUTO = function (nombre) {
  return new RegExp('\\b' + nombre + '\\s*=\\s*"([^"]*)"', 'i');
};
const RE_RUTA = new RegExp('^\\/?(assets\\/[A-Za-z0-9._()\\-]+\\.' + EXT + ')$', 'i');
const RE_RUTA_SUELTA = new RegExp('(["\'(])\\/?(assets\\/[A-Za-z0-9._()\\-]+\\.' + EXT + ')(?=["\')?\\s])', 'gi');
const RE_ALT = /\{\{\s*t\(\s*['"]([^'"]+)['"]\s*\)\s*\}\}/;

function paginaDeArchivo(rel) {
  const m = /^paginas[\\/]([^\\/]+)\.njk$/.exec(rel);
  return m ? m[1] : 'comun';
}

function leerInventario() {
  const porRuta = new Map();

  function anotar(ruta, pagina, rol, altClave) {
    let f = porRuta.get(ruta);
    if (!f) {
      f = { ruta: ruta, nombre: path.basename(ruta), usos: [], rol: rol, altClave: altClave || null };
      porRuta.set(ruta, f);
    }
    if (!f.usos.some(function (u) { return u.pagina === pagina; })) {
      f.usos.push({ pagina: pagina, nombre: PAGINAS[pagina] || pagina });
    }
    // Si una misma foto sale como principal en algún sitio, manda ese papel.
    if (rol === 'principal' && f.rol !== 'principal') f.rol = 'principal';
    if (altClave && !f.altClave) f.altClave = altClave;
  }

  function recorrer(dir, rel) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
      const ruta = path.join(dir, e.name);
      const relativa = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) return recorrer(ruta, relativa);
      if (!e.name.endsWith('.njk')) return;
      const pagina = paginaDeArchivo(relativa);
      let texto = fs.readFileSync(ruta, 'utf8');

      texto = texto.replace(RE_IMG, function (etiqueta) {
        const alt = (RE_ATRIBUTO('alt').exec(etiqueta) || [])[1] || '';
        const altClave = (RE_ALT.exec(alt) || [])[1] || null;
        [['src', 'principal'], ['data-hover', 'hover']].forEach(function (par) {
          const v = (RE_ATRIBUTO(par[0]).exec(etiqueta) || [])[1];
          const m = v && RE_RUTA.exec(v);
          if (m) anotar(m[1], pagina, par[1], altClave);
        });
        return ' ';
      });

      // Lo que quede fuera de las etiquetas <img>: póster, og:image, fondos en línea.
      let m;
      RE_RUTA_SUELTA.lastIndex = 0;
      while ((m = RE_RUTA_SUELTA.exec(texto))) anotar(m[2], pagina, 'otro', null);
    });
  }
  recorrer(DIR_VISTAS, '');

  const lista = Array.from(porRuta.values());
  // Solo las que existen en el repo: una ruta mal escrita en una plantilla no
  // debe aparecer como foto editable.
  return lista.filter(function (f) {
    return fs.existsSync(path.join(__dirname, '..', f.ruta));
  }).sort(function (a, b) { return a.ruta.localeCompare(b.ruta); });
}

const inventario = leerInventario();
const rutasValidas = new Set(inventario.map(function (f) { return f.ruta; }));

/* ------------------------- qué fotos están cambiadas ------------------------- */
let cambiadas = new Map(); // ruta -> versión (texto ISO de la fecha)
let leidoEn = 0;
let cargando = null;
let ultimaLecturaOk = false;
let avisoTablaFaltante = false;

function cargarUnaVez() {
  return rest.leerTodas(URL_SB, CLAVE_SB, 'medios?select=ruta,subido')
    .then(function (filas) {
      const mapa = new Map();
      filas.forEach(function (f) {
        if (f && rutasValidas.has(f.ruta)) mapa.set(f.ruta, String(f.subido || ''));
      });
      cambiadas = mapa;
      ultimaLecturaOk = true;
    })
    .catch(function (err) {
      ultimaLecturaOk = false;
      // La tabla puede no existir si nunca se ejecutó el SQL: no es un fallo de
      // la web, y avisar una sola vez basta.
      if (err.status === 404 || (err.cuerpo || '').indexOf('42P01') !== -1) {
        if (!avisoTablaFaltante) console.error('Fotos: la tabla "medios" no existe; se sirven las fotos del repo.');
        avisoTablaFaltante = true;
      } else {
        console.error('Fotos: Supabase no respondió, se sirven las del repo:', err.message);
      }
    })
    .then(function () { leidoEn = Date.now(); cargando = null; });
}

function refrescarSiToca() {
  if (!haySupabase || cargando || Date.now() - leidoEn < TTL_MS) return;
  cargando = cargarUnaVez();
}

function recargar() {
  if (!haySupabase) return Promise.resolve();
  leidoEn = 0;
  if (!cargando) cargando = cargarUnaVez();
  return cargando;
}

function urlPublica(ruta, version) {
  const v = encodeURIComponent(version || '');
  return URL_SB + '/storage/v1/object/public/' + BUCKET + '/' + ruta + (v ? '?v=' + v : '');
}

/* Sustituye, en el HTML ya generado, cada foto cambiada por la nueva. Solo toca
   rutas entre comillas o paréntesis (src="assets/…", url(assets/…)); una URL
   absoluta que termine en la misma ruta no se confunde con ella. */
function aplicar(html) {
  refrescarSiToca();
  if (cambiadas.size === 0 || typeof html !== 'string') return html;
  return html.replace(RE_RUTA_SUELTA, function (todo, abre, ruta) {
    const v = cambiadas.get(ruta);
    if (v === undefined) return todo;
    return abre + urlPublica(ruta, v);
  });
}

/* --------------------------------- escritura --------------------------------- */
function errorDe(res, texto, mensaje) {
  const err = new Error(mensaje + ' (' + res.status + ')' + (texto ? ': ' + texto.slice(0, 200) : ''));
  err.status = res.status;
  err.cuerpo = texto;
  return err;
}

let bucketListo = false;
async function asegurarBucket() {
  if (bucketListo) return;
  const base = URL_SB + '/storage/v1/bucket';
  const ya = await rest.pedir(base + '/' + BUCKET, { headers: rest.cabeceras(CLAVE_SB) });
  if (ya.ok) { bucketListo = true; return; }
  // Si no existe, se crea: público (las fotos las ve cualquiera), solo imágenes.
  const res = await rest.pedir(base, {
    method: 'POST',
    headers: rest.cabeceras(CLAVE_SB, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      id: BUCKET, name: BUCKET, public: true,
      file_size_limit: MAX_BYTES,
      allowed_mime_types: ['image/webp', 'image/png', 'image/jpeg']
    })
  });
  const texto = await res.text();
  // 409 = ya existía (otra petición lo creó a la vez): vale.
  if (!res.ok && res.status !== 409 && texto.indexOf('already exists') === -1) {
    throw errorDe(res, texto, 'No se pudo crear el almacén de fotos');
  }
  bucketListo = true;
}

/* Lo que de verdad es el archivo, mirando sus primeros bytes. El tipo que
   anuncia el navegador no se cree: lo manda quien sube. */
function tipoReal(b) {
  if (b.length < 12) return null;
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  return null;
}

async function subir(ruta, buffer) {
  if (!rutasValidas.has(ruta)) {
    const e = new Error('Esa foto no existe'); e.codigo = 'RUTA'; throw e;
  }
  const tipo = tipoReal(buffer);
  if (!tipo) {
    const e = new Error('El archivo no es una imagen WebP, PNG o JPG'); e.codigo = 'TIPO'; throw e;
  }
  if (!haySupabase) {
    const e = new Error('Supabase no está configurado'); e.codigo = 'SIN_SUPABASE'; throw e;
  }
  await asegurarBucket();

  async function subirArchivo() {
    return rest.pedir(URL_SB + '/storage/v1/object/' + BUCKET + '/' + ruta, {
      method: 'POST',
      headers: rest.cabeceras(CLAVE_SB, { 'Content-Type': tipo, 'x-upsert': 'true' }),
      body: buffer,
      plazo: 60000
    });
  }
  let res = await subirArchivo();
  if (!res.ok && (res.status === 404 || res.status === 400)) {
    // Puede que alguien haya borrado el almacén desde el panel de Supabase
    // mientras el servidor seguía en marcha: se vuelve a crear y se reintenta una vez.
    const texto = await res.text();
    if (/bucket not found/i.test(texto)) {
      bucketListo = false;
      await asegurarBucket();
      res = await subirArchivo();
    } else {
      throw errorDe(res, texto, 'No se pudo subir la foto');
    }
  }
  if (!res.ok) throw errorDe(res, await res.text(), 'No se pudo subir la foto');

  const version = new Date().toISOString();
  await rest.subirFilas(URL_SB, CLAVE_SB, 'medios', 'ruta', [{ ruta: ruta, subido: version }]);
  cambiadas.set(ruta, version);
  return { version: version, url: urlPublica(ruta, version) };
}

async function restaurar(ruta) {
  if (!rutasValidas.has(ruta)) {
    const e = new Error('Esa foto no existe'); e.codigo = 'RUTA'; throw e;
  }
  if (!haySupabase) {
    const e = new Error('Supabase no está configurado'); e.codigo = 'SIN_SUPABASE'; throw e;
  }
  // Primero la fila: es lo que decide qué foto sirve la web. Si el borrado del
  // archivo fallara después, solo queda un archivo huérfano sin efecto.
  const f = await rest.pedir(URL_SB + '/rest/v1/medios?ruta=eq.' + encodeURIComponent(ruta), {
    method: 'DELETE', headers: rest.cabeceras(CLAVE_SB, { Prefer: 'return=minimal' })
  });
  if (!f.ok) throw errorDe(f, await f.text(), 'No se pudo volver a la foto original');
  cambiadas.delete(ruta);

  const o = await rest.pedir(URL_SB + '/storage/v1/object/' + BUCKET + '/' + ruta, {
    method: 'DELETE', headers: rest.cabeceras(CLAVE_SB)
  });
  if (!o.ok && o.status !== 404) console.error('Fotos: no se pudo borrar el archivo de ' + ruta + ' (' + o.status + ')');
}

/* Para el panel: el inventario con el estado de cada foto. */
function lista() {
  return inventario.map(function (f) {
    const v = cambiadas.get(f.ruta);
    return {
      ruta: f.ruta,
      nombre: f.nombre,
      usos: f.usos,
      rol: f.rol,
      altClave: f.altClave,
      cambiada: v !== undefined,
      // Con qué se ve ahora: la nueva si la hay, si no la del repo.
      vista: v !== undefined ? urlPublica(f.ruta, v) : '/' + f.ruta
    };
  });
}

module.exports = {
  aplicar: aplicar,
  lista: lista,
  subir: subir,
  restaurar: restaurar,
  recargar: recargar,
  lecturaAlDia: function () { return !haySupabase || ultimaLecturaOk; },
  tipoReal: tipoReal,
  inventario: function () { return inventario; },
  haySupabase: haySupabase,
  MAX_BYTES: MAX_BYTES,
  PAGINAS: PAGINAS
};
