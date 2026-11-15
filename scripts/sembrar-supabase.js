/* Sube data/contenido.json a la tabla `contenido` de Supabase.

   Antes hay que haber ejecutado supabase/01-esquema.sql en el SQL Editor.

   Uso:
     SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node scripts/sembrar-supabase.js
     ... --simular    solo dice qué haría

   Por defecto NO pisa las traducciones que ya estén en la base: si una fila
   tiene alemán escrito, se conserva. Con --forzar se sobrescribe todo con el
   JSON del repo. */
'use strict';
const fs = require('fs');
const path = require('path');
const rest = require('../lib/supabase-rest');

const RUTA_JSON = path.join(__dirname, '..', 'data', 'contenido.json');
// .trim(): un espacio o salto de línea arrastrado al pegar la clave rompe
// fetch con un error que no dice nada del carácter sobrante.
const URL_SB = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const CLAVE_SB = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const SIMULAR = process.argv.includes('--simular');
const FORZAR = process.argv.includes('--forzar');
const LOTE = 100;

if (!URL_SB || !CLAVE_SB) {
  console.error('Faltan SUPABASE_URL y SUPABASE_SERVICE_KEY.');
  console.error('Están en el panel de Supabase, Settings -> API Keys.');
  process.exit(1);
}
// Escribir exige la clave secreta. Con la pública, cada lote fallaría con
// 401 a mitad de la subida; mejor decirlo antes de empezar.
if (CLAVE_SB.startsWith('sb_publishable_')) {
  console.error('SUPABASE_SERVICE_KEY tiene la clave PÚBLICA (sb_publishable_…).');
  console.error('Para sembrar hace falta la secreta (sb_secret_…), del bloque');
  console.error('"Secret keys" en Settings -> API Keys.');
  process.exit(1);
}

// rest.cabeceras decide sola si la clave es nueva (sb_secret_…, solo apikey)
// o antigua (service_role JWT, apikey + Bearer). Ver lib/supabase-rest.js.
const cabeceras = rest.cabeceras(CLAVE_SB, { 'Content-Type': 'application/json' });

/* Paginado a propósito. Supabase corta en 1.000 filas y no avisa: si esta
   lectura viniera truncada, las filas que no se vieran parecerían inexistentes
   y la subida les machacaría el alemán y el inglés ya escritos. */
async function leerExistentes() {
  let filas;
  try {
    filas = await rest.leerTodas(URL_SB, CLAVE_SB, 'contenido?select=clave,de,en,es&order=clave');
  } catch (err) {
    if (err.status === 404 || (err.cuerpo || '').includes('42P01')) {
      throw new Error('La tabla `contenido` no existe. Ejecuta supabase/01-esquema.sql primero.');
    }
    throw err;
  }
  const mapa = {};
  filas.forEach(function (f) { mapa[f.clave] = f; });
  return mapa;
}

async function subir(filas) {
  const res = await rest.pedir(URL_SB + '/rest/v1/contenido?on_conflict=clave', {
    method: 'POST',
    headers: Object.assign({}, cabeceras, { Prefer: 'resolution=merge-duplicates' }),
    body: JSON.stringify(filas),
    plazo: 20000 // un lote de 100 filas puede tardar más que una lectura
  });
  if (!res.ok) throw new Error('Supabase respondió ' + res.status + ': ' + (await res.text()));
}

(async function () {
  const contenido = JSON.parse(fs.readFileSync(RUTA_JSON, 'utf8'));
  const existentes = await leerExistentes();

  const filas = [];
  let conservadas = 0;
  Object.keys(contenido).forEach(function (clave) {
    const c = contenido[clave];
    const ya = existentes[clave];
    const fila = {
      clave: clave,
      es: c.es || '',
      de: c.de || '',
      en: c.en || '',
      tipo: c.tipo || 'texto',
      seccion: c.seccion || ''
    };
    if (ya && !FORZAR) {
      // No se pisa una traducción que ya exista en la base.
      if ((ya.de || '').trim()) { fila.de = ya.de; conservadas++; }
      if ((ya.en || '').trim()) { fila.en = ya.en; conservadas++; }
    }
    filas.push(fila);
  });

  const nuevas = filas.filter(function (f) { return !existentes[f.clave]; }).length;
  console.log('claves en el repo: ' + filas.length +
    ' · ya en la base: ' + Object.keys(existentes).length +
    ' · nuevas: ' + nuevas +
    ' · traducciones conservadas: ' + conservadas);

  if (SIMULAR) { console.log('[SIMULACION] no se subió nada.'); return; }

  for (let i = 0; i < filas.length; i += LOTE) {
    await subir(filas.slice(i, i + LOTE));
    console.log('  subidas ' + Math.min(i + LOTE, filas.length) + '/' + filas.length);
  }
  console.log('Listo.');
})().catch(function (err) {
  console.error('Error: ' + err.message);
  process.exit(1);
});
