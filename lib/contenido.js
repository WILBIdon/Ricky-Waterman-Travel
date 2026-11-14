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

const URL_SB = process.env.SUPABASE_URL || '';
const CLAVE_SB = process.env.SUPABASE_SERVICE_KEY || '';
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

/* Refresca la caché si toca. No bloquea: si Supabase tarda o falla, se sigue
   sirviendo lo que ya hay (al principio, el JSON del repo). */
function refrescarSiToca() {
  if (!haySupabase) return;
  if (cargando) return;
  if (Date.now() - leidoEn < TTL_MS) return;
  cargando = desdeSupabase()
    .then(function (mapa) {
      if (Object.keys(mapa).length === 0) {
        // Una tabla vacía (todavía sin sembrar) no debe dejar la web sin textos.
        console.error('Supabase devolvió 0 filas: se mantiene data/contenido.json');
      } else {
        // Las claves que falten en la base siguen saliendo del repo, así que una
        // lectura parcial degrada a texto viejo, nunca a un hueco en blanco.
        cache = Object.assign({}, delRepo, mapa);
      }
      leidoEn = Date.now();
    })
    .catch(function (err) {
      // Se reintenta al expirar el TTL; mientras, queda el respaldo.
      leidoEn = Date.now();
      console.error('Supabase no respondió, se usa data/contenido.json:', err.message);
    })
    .then(function () { cargando = null; });
}

/* Invalida la caché. La llamará el panel al guardar, para que el cambio se
   vea en la web sin esperar al TTL. */
function recargar() {
  leidoEn = 0;
  refrescarSiToca();
  return cargando || Promise.resolve();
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
  todo: todo,
  sinTraducir: sinTraducir,
  haySupabase: haySupabase,
  IDIOMAS: IDIOMAS,
  IDIOMA_RESPALDO: IDIOMA_RESPALDO
};
