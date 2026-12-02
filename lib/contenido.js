/* De dónde salen los textos de la web. Fase 1 del Plan V2.

   Dos fuentes, en este orden:

   1. data/contenido.json — vive en el repo. Es la fuente única mientras no
      haya claves de Supabase, y el respaldo cuando sí las hay. La web NO debe
      quedarse sin textos porque un servicio externo no responda, que era el
      riesgo apuntado en el plan.

   2. Supabase (tabla `contenido`) — si están las variables de entorno. Se lee
      por la API REST con fetch, sin dependencia nueva, y se guarda en memoria.
      Lo que se edite en el panel se ve al instante llamando a recargar().

   Lo de Supabase se mezcla ENCIMA del JSON: una clave que exista en la base
   gana, una que no esté sigue saliendo del repo.

   Variables de entorno (en Railway, nunca en el repo):
     SUPABASE_URL          https://xxxx.supabase.co
     SUPABASE_SERVICE_KEY  service_role (solo servidor)
   Sin ellas el módulo funciona igual, leyendo solo del JSON. */
'use strict';
const fs = require('fs');
const path = require('path');
const rest = require('./supabase-rest');

const RUTA_JSON = path.join(__dirname, '..', 'data', 'contenido.json');
const IDIOMAS = ['de', 'en', 'es'];
const IDIOMA_RESPALDO = 'es';
const TTL_MS = 60 * 1000;
const PRODUCCION = process.env.NODE_ENV === 'production';

// .trim(): un espacio o salto de línea arrastrado al pegar la clave (en el
// .env o en las variables de Railway) rompería fetch con "invalid header
// value", y la web se quedaría sirviendo solo del repo sin decir por qué.
const URL_SB = (process.env.SUPABASE_URL || '').trim();
const CLAVE_SB = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const haySupabase = Boolean(URL_SB && CLAVE_SB);

/* ----------------------------- el respaldo ----------------------------- */
let delRepo = {};
try {
  delRepo = JSON.parse(fs.readFileSync(RUTA_JSON, 'utf8'));
} catch (err) {
  console.error('No se pudo leer data/contenido.json:', err.message);
}

/* ------------------------------- la caché ------------------------------- */
let cache = Object.assign({}, delRepo);
let leidoEn = 0;
let cargando = null;
// ¿La última lectura de Supabase funcionó? El panel se niega a editar si no:
// sin ella la caché podría ser solo el respaldo del repo, y guardar encima de
// textos que en la base están más nuevos los pisaría sin que nadie lo notara.
let ultimaLecturaOk = false;
// Se incrementa en cada recargar(). Deja que una lectura ya en vuelo sepa si
// quedó obsoleta por una invalidación posterior a que ella arrancara.
let generacionPedida = 0;

async function desdeSupabase() {
  // Paginado: Supabase corta en 1.000 filas y no avisa. Ver lib/supabase-rest.js.
  const filas = await rest.leerTodas(URL_SB, CLAVE_SB, 'contenido?select=clave,de,en,es,tipo');
  const mapa = {};
  filas.forEach(function (f) {
    if (!f || !f.clave) return;
    mapa[f.clave] = { es: f.es || '', de: f.de || '', en: f.en || '', tipo: f.tipo || 'texto' };
  });
  return mapa;
}

/* Mezcla por CAMPO, no por clave entera. Si no fuera así, una fila de
   Supabase con, por ejemplo, el español vacío (alguien borró la celda para
   reescribirla) sustituiría también el buen alemán e inglés que hubiera en
   el repo para esa clave, y de paso el español bueno del propio repo. */
function fusionar(repo, deSupabase) {
  const resultado = Object.assign({}, repo);
  Object.keys(deSupabase).forEach(function (clave) {
    const base = repo[clave] || {};
    const sb = deSupabase[clave];
    resultado[clave] = {
      es: (sb.es || '').trim() ? sb.es : (base.es || ''),
      de: (sb.de || '').trim() ? sb.de : (base.de || ''),
      en: (sb.en || '').trim() ? sb.en : (base.en || ''),
      tipo: sb.tipo || base.tipo || 'texto',
      seccion: base.seccion
    };
  });
  return resultado;
}

/* Hace una lectura. Si, mientras estaba en vuelo, se pidió una recarga
   (recargar() incrementa generacionPedida), esta lectura pudo haber
   arrancado ANTES de esa invalidación y no reflejarla: se encadena otra
   antes de darse por terminada, para que quien esperó recargar() no se
   quede con datos de antes de su propio guardado. */
function cargarUnaVez() {
  const miGeneracion = generacionPedida;
  return desdeSupabase()
    .then(function (mapa) {
      ultimaLecturaOk = true;
      if (Object.keys(mapa).length === 0) {
        // Una tabla vacía (todavía sin sembrar) no debe dejar la web sin textos.
        console.error('Supabase devolvió 0 filas: se mantiene data/contenido.json');
      } else {
        cache = fusionar(delRepo, mapa);
      }
    })
    .catch(function (err) {
      // Se reintenta al expirar el TTL; mientras, queda el respaldo.
      ultimaLecturaOk = false;
      console.error('Supabase no respondió, se usa data/contenido.json:', err.message);
    })
    .then(function () {
      leidoEn = Date.now();
      cargando = null;
      if (miGeneracion !== generacionPedida) {
        cargando = cargarUnaVez();
        return cargando;
      }
    });
}

/* Refresca la caché si toca. No bloquea: si Supabase tarda o falla, se sigue
   sirviendo lo que ya hay (al principio, el JSON del repo). */
function refrescarSiToca() {
  if (!haySupabase) return;
  if (cargando) return;
  if (Date.now() - leidoEn < TTL_MS) return;
  cargando = cargarUnaVez();
}

/* Invalida la caché y espera una lectura que arranque DESPUÉS de esta
   llamada. La usará el panel al guardar, para que el cambio se vea en la
   web sin esperar al TTL ni devolver, por casualidad, el resultado de una
   lectura periódica que ya estaba en vuelo antes del guardado. */
function recargar() {
  // Sin claves de Supabase no hay nada que recargar; no se lanza una lectura
  // que fallaría siempre.
  if (!haySupabase) return Promise.resolve();
  generacionPedida++;
  leidoEn = 0;
  if (!cargando) cargando = cargarUnaVez();
  return cargando;
}

/* Guarda en Supabase los campos cambiados de UNA clave y refresca la caché,
   para que la web los muestre al instante. `campos` solo lleva los idiomas
   que cambiaron ({ de: '…' }). Es la única vía de escritura del panel.
   Solo se editan claves que ya existen: el panel no inventa filas. */
async function guardar(clave, campos) {
  const base = cache[clave];
  if (!base) {
    const e = new Error('La clave "' + clave + '" no existe');
    e.codigo = 'CLAVE_DESCONOCIDA';
    throw e;
  }
  if (!haySupabase) {
    const e = new Error('Supabase no está configurado');
    e.codigo = 'SIN_SUPABASE';
    throw e;
  }
  // tipo y sección viajan siempre: si la fila aún no existe en la base (antes
  // de sembrar), el upsert la crea completa; si existe, quedan igual.
  const fila = Object.assign({ clave: clave, tipo: base.tipo || 'texto', seccion: base.seccion || null }, campos);
  await rest.subirFilas(URL_SB, CLAVE_SB, 'contenido', 'clave', [fila]);
  await recargar();
}

/* --------------------------- la función t() --------------------------- */
function valorDe(entrada, idioma) {
  if (!entrada) return null;
  const propio = (entrada[idioma] || '').trim();
  if (propio) return entrada[idioma];
  const resp = (entrada[IDIOMA_RESPALDO] || '').trim();
  if (resp) return entrada[IDIOMA_RESPALDO];
  return null;
}

/* Devuelve el t() de un idioma. Si falta la traducción cae al español, que es
   lo que hay escrito hoy: con tres idiomas es mejor mostrar el texto en otro
   idioma que dejar el hueco en blanco. */
function textos(idioma) {
  const lang = IDIOMAS.indexOf(idioma) === -1 ? IDIOMA_RESPALDO : idioma;
  refrescarSiToca();
  const datos = cache;
  return function t(clave) {
    const valor = valorDe(datos[clave], lang);
    if (valor !== null) return valor;
    console.error('Falta el texto "' + clave + '"');
    return PRODUCCION ? '' : '[[' + clave + ']]';
  };
}

/* Para el panel y los scripts: todas las entradas, con su estado de traducción. */
function todo() {
  return cache;
}
function sinTraducir(idioma) {
  return Object.keys(cache).filter(function (k) {
    return !(cache[k][idioma] || '').trim();
  });
}

module.exports = {
  textos: textos,
  recargar: recargar,
  guardar: guardar,
  lecturaAlDia: function () { return ultimaLecturaOk; },
  todo: todo,
  sinTraducir: sinTraducir,
  haySupabase: haySupabase,
  IDIOMAS: IDIOMAS,
  IDIOMA_RESPALDO: IDIOMA_RESPALDO
};
