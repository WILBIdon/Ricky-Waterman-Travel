/* Respaldo completo de lo que NO está en el código: los textos de la web (tabla
   `contenido`, los 3 idiomas), qué fotos cambió Ricky (tabla `medios`) y esas
   fotos (almacén `medios`). El código y las fotos originales ya están a salvo en
   GitHub; esto cubre lo que solo existe en Supabase.

   Qué se hace con ello:
     - Cada pocas horas el servidor mira si algo cambió y, si es así, guarda un
       zip en el almacén PRIVADO `respaldos` de Supabase. Se conservan los
       últimos 30. Si no hay cambios, no se guarda otro (no se llena el espacio).
     - El panel permite descargar una copia completa en cualquier momento, a tu
       propio ordenador: así los respaldos no dependen solo de Supabase.
     - scripts/restaurar.js devuelve un zip a Supabase.

   Qué lleva el zip: LEEME.txt (cómo usarlo), manifest.json (qué hay y su huella
   SHA-256, para detectar un zip dañado o manipulado), contenido.json y .csv (el
   CSV se abre en Excel o Google Sheets), medios.json, fotos/…, entorno.txt (SOLO
   los NOMBRES de las variables configuradas; jamás sus valores).
   Lo que NUNCA lleva: claves, contraseñas ni tokens.

   Seguridad: el almacén se crea PRIVADO y, antes de subir nada, se comprueba que
   siga siéndolo; si alguien lo hiciera público, se niega a subir (un respaldo
   público regalaría todos los textos y fotos a cualquiera con la dirección). */
'use strict';
const crypto = require('crypto');
const rest = require('./supabase-rest');
const zip = require('./zip');

const BUCKET = 'respaldos';
const BUCKET_FOTOS = 'medios';
const MANTENER = 30;
const LIMITE_ZIP_NUBE = 45 * 1024 * 1024;   // el plan gratuito de Supabase admite 50 MB por archivo
const MAX_FOTO = 12 * 1024 * 1024;
const MAX_FOTOS_TOTAL = 150 * 1024 * 1024;
const CADA_MS = 6 * 60 * 60 * 1000;
const RE_FOTO = /^assets\/[A-Za-z0-9._()\-]+\.(webp|png|jpe?g|gif|avif)$/i;
const RE_NOMBRE = /^respaldo-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-[0-9a-f]{8}\.zip$/;
const NOMBRES_ENTORNO = ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'SUPABASE_ANON_KEY', 'ADMIN_EMAILS', 'ANTHROPIC_API_KEY', 'SITIO_URL', 'EMAIL_CONTACTO', 'TRADUCTOR_MODELO'];

function config() {
  return {
    url: (process.env.SUPABASE_URL || '').trim().replace(/\/$/, ''),
    clave: (process.env.SUPABASE_SERVICE_KEY || '').trim()
  };
}
function disponible() { const c = config(); return Boolean(c.url && c.clave); }

function falla(motivo, codigo) { const e = new Error(motivo); e.motivo = motivo; e.codigo = codigo; return e; }
function sha(b) { return crypto.createHash('sha256').update(b).digest('hex'); }

/* ------------------------------- leer de Supabase ------------------------------- */
async function leerTodo(cfg) {
  cfg = cfg || config();
  const avisos = [];
  const contenido = await rest.leerTodas(cfg.url, cfg.clave, 'contenido?select=clave,es,de,en,tipo,seccion,nota,actualizado&order=clave');
  let medios = [];
  try {
    medios = await rest.leerTodas(cfg.url, cfg.clave, 'medios?select=ruta,subido&order=ruta');
  } catch (err) {
    // La tabla `medios` puede no existir si nunca se cambió una foto.
    if (err.status === 404) avisos.push('No hay tabla de fotos todavía (nadie ha cambiado ninguna foto).');
    else throw err;
  }
  const fotos = [];
  let total = 0;
  for (const m of medios) {
    if (!RE_FOTO.test(m.ruta)) { avisos.push('Foto con nombre no válido, no se copia: ' + String(m.ruta).slice(0, 80)); continue; }
    let res;
    try {
      res = await rest.pedir(cfg.url + '/storage/v1/object/authenticated/' + BUCKET_FOTOS + '/' + m.ruta, { headers: rest.cabeceras(cfg.clave), plazo: 60000 });
    } catch (err) {
      throw falla('No se pudo descargar la foto ' + m.ruta + ': ' + err.message);
    }
    if (!res.ok) {
      // Según la versión, Supabase avisa de un archivo que no existe con 404 o con 400 y "statusCode":"404" en el cuerpo.
      const cuerpo = res.status === 400 ? await res.text() : '';
      if (res.status === 404 || (res.status === 400 && /"statusCode"\s*:\s*"?404|not.?found/i.test(cuerpo))) {
        avisos.push('La foto ' + m.ruta + ' figura como cambiada pero su archivo no está en el almacén.');
        continue;
      }
      throw falla('Supabase respondió ' + res.status + ' al descargar la foto ' + m.ruta);
    }
    const datos = Buffer.from(await res.arrayBuffer());
    if (datos.length > MAX_FOTO) { avisos.push('La foto ' + m.ruta + ' pesa demasiado para copiarla (' + Math.round(datos.length / 1048576) + ' MB).'); continue; }
    total += datos.length;
    if (total > MAX_FOTOS_TOTAL) { avisos.push('Se alcanzó el máximo de fotos por copia; falta ' + m.ruta + ' y las siguientes.'); break; }
    fotos.push({ ruta: m.ruta, datos: datos });
  }
  return { contenido: contenido, medios: medios, fotos: fotos, avisos: avisos };
}

/* ------------------------------- armar el zip ------------------------------- */
function celdaCsv(v) {
  let t = v == null ? '' : String(v);
  // Evita que Excel interprete un texto como fórmula (=, @, o +/- seguido de algo que no sea número).
  if (/^[=@]/.test(t) || /^[+\-](?![\d\s])/.test(t)) t = "'" + t;
  return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
}
function csv(filas) {
  const cols = ['clave', 'seccion', 'tipo', 'es', 'de', 'en', 'actualizado'];
  const lineas = [cols.join(',')];
  filas.forEach(function (f) { lineas.push(cols.map(function (c) { return celdaCsv(f[c]); }).join(',')); });
  return '﻿' + lineas.join('\r\n') + '\r\n';
}

function huellaDe(datos) {
  const h = crypto.createHash('sha256');
  h.update(JSON.stringify(datos.contenido.map(function (f) { return [f.clave, f.es, f.de, f.en, f.tipo, f.seccion, f.nota]; })));
  h.update(JSON.stringify(datos.medios.map(function (m) { return [m.ruta, m.subido]; })));
  datos.fotos.slice().sort(function (a, b) { return a.ruta < b.ruta ? -1 : 1; }).forEach(function (f) { h.update(f.ruta + ':' + sha(f.datos)); });
  return h.digest('hex');
}

function leeme(m) {
  return [
    'COPIA DE SEGURIDAD — Waterman Experience Tour',
    'Creada: ' + m.creado + ' (hora UTC)',
    '',
    'Qué hay aquí:',
    '  contenido.csv    Todos los textos de la web en español, alemán e inglés. Se abre con Excel o Google Sheets.',
    '  contenido.json   Lo mismo, en el formato que usa el programa para restaurar.',
    '  medios.json      Qué fotos cambió Ricky desde el panel.',
    '  fotos/           Esas fotos (con la misma ruta que tienen en la web).',
    '  manifest.json    Lista de archivos con su huella SHA-256, para comprobar que nada está dañado.',
    '  entorno.txt      Qué variables de configuración existen (solo los nombres; sin claves).',
    '',
    'Cuántos: ' + m.conteo.contenido + ' textos, ' + m.conteo.medios + ' fotos cambiadas (' + m.conteo.fotos + ' archivos incluidos).',
    '',
    'Cómo restaurar (hace falta quien programa la web, o un ordenador con Node 22):',
    '  node --env-file=.env scripts/restaurar.js este-archivo.zip            (solo muestra qué cambiaría)',
    '  node --env-file=.env scripts/restaurar.js este-archivo.zip --aplicar  (lo aplica; antes guarda una copia de lo que hay)',
    '',
    'Qué NO está aquí: el código de la web y las fotos originales (están en GitHub), las claves y contraseñas',
    '(están en Railway y Supabase) y el usuario del panel (está en Supabase → Authentication).',
    ''
  ].join('\n');
}

function nombreDe(ahora, huella) {
  const p = function (n) { return String(n).padStart(2, '0'); };
  return 'respaldo-' + ahora.getUTCFullYear() + '-' + p(ahora.getUTCMonth() + 1) + '-' + p(ahora.getUTCDate()) + '_' + p(ahora.getUTCHours()) + '-' + p(ahora.getUTCMinutes()) + '-' + huella.slice(0, 8) + '.zip';
}

/* datos (de leerTodo) → { nombre, buffer, huella, conteo, avisos }. `extra`: archivos añadidos (el script completo mete el código). */
function armar(datos, opciones) {
  const o = opciones || {};
  const ahora = o.ahora || new Date();
  const sinFotos = Boolean(o.sinFotos);
  const huella = huellaDe(datos);
  const archivos = [];
  const avisos = datos.avisos.slice();
  const json = function (x) { return JSON.stringify(x, null, 2) + '\n'; };

  archivos.push({ nombre: 'contenido.json', datos: json(datos.contenido) });
  archivos.push({ nombre: 'contenido.csv', datos: csv(datos.contenido) });
  archivos.push({ nombre: 'medios.json', datos: json(datos.medios) });
  archivos.push({ nombre: 'entorno.txt', datos: 'Variables de configuración (solo nombres, nunca valores):\n' + NOMBRES_ENTORNO.map(function (n) { return '  ' + n + ': ' + (process.env[n] ? 'configurada' : 'NO configurada'); }).join('\n') + '\n' });
  if (sinFotos) avisos.push('Las fotos no caben en el respaldo automático: descarga la copia completa desde el panel para tenerlas.');
  else datos.fotos.forEach(function (f) { archivos.push({ nombre: 'fotos/' + f.ruta, datos: f.datos }); });
  (o.extra || []).forEach(function (x) { archivos.push(x); });

  const manifest = {
    version: 1,
    creado: ahora.toISOString(),
    proyecto: (function () { try { return new URL(config().url).hostname; } catch (e) { return ''; } })(),
    conteo: { contenido: datos.contenido.length, medios: datos.medios.length, fotos: sinFotos ? 0 : datos.fotos.length },
    huella: huella,
    archivos: archivos.map(function (a) { const b = Buffer.isBuffer(a.datos) ? a.datos : Buffer.from(a.datos, 'utf8'); return { nombre: a.nombre, bytes: b.length, sha256: sha(b) }; }),
    avisos: avisos
  };
  const todos = [{ nombre: 'LEEME.txt', datos: leeme(manifest) }, { nombre: 'manifest.json', datos: json(manifest) }].concat(archivos);
  return { nombre: nombreDe(ahora, huella), buffer: zip.crearZip(todos, ahora), huella: huella, conteo: manifest.conteo, avisos: avisos };
}

/* ------------------------------- el almacén privado ------------------------------- */
async function infoBucket(cfg) {
  const r = await rest.pedir(cfg.url + '/storage/v1/bucket/' + BUCKET, { headers: rest.cabeceras(cfg.clave) });
  if (r.status === 404 || r.status === 400) { const t = await r.text(); if (/not found/i.test(t) || r.status === 404) return null; throw falla('Supabase respondió ' + r.status + ' al mirar el almacén de respaldos.'); }
  if (!r.ok) throw falla('Supabase respondió ' + r.status + ' al mirar el almacén de respaldos.');
  return r.json();
}

async function asegurarBucketPrivado(cfg) {
  let info = await infoBucket(cfg);
  if (!info) {
    const res = await rest.pedir(cfg.url + '/storage/v1/bucket', {
      method: 'POST',
      headers: rest.cabeceras(cfg.clave, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: LIMITE_ZIP_NUBE, allowed_mime_types: ['application/zip'] })
    });
    const texto = await res.text();
    if (!res.ok && res.status !== 409 && texto.indexOf('already exists') === -1) {
      throw falla('No se pudo crear el almacén privado de respaldos (' + res.status + '): ' + texto.slice(0, 160));
    }
    info = await infoBucket(cfg);
    if (!info) throw falla('El almacén de respaldos no aparece después de crearlo.');
  }
  if (info.public !== false) {
    throw falla('El almacén "' + BUCKET + '" de Supabase es PÚBLICO: cualquiera con la dirección podría descargar tus copias. Ponlo en privado (Storage → respaldos → Edit bucket) y se reanuda solo.', 'PUBLICO');
  }
}

async function listar(cfg) {
  const r = await rest.pedir(cfg.url + '/storage/v1/object/list/' + BUCKET, {
    method: 'POST',
    headers: rest.cabeceras(cfg.clave, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefix: '', limit: 1000, offset: 0, sortBy: { column: 'name', order: 'desc' } })
  });
  if (!r.ok) throw falla('Supabase respondió ' + r.status + ' al listar los respaldos.');
  const lista = await r.json();
  // Más recientes primero. Se ordena por fecha de subida; el nombre solo desempata
  // (dos copias del mismo minuto se distinguen por la huella, que no es cronológica).
  const cuando = function (o) { return o.created_at || o.updated_at || ''; };
  return (Array.isArray(lista) ? lista : []).filter(function (o) { return RE_NOMBRE.test(o.name); })
    .sort(function (a, b) { return cuando(b).localeCompare(cuando(a)) || (a.name < b.name ? 1 : -1); });
}

async function podar(cfg, lista) {
  const sobran = lista.slice(MANTENER).map(function (o) { return o.name; });
  if (!sobran.length) return 0;
  const r = await rest.pedir(cfg.url + '/storage/v1/object/' + BUCKET, {
    method: 'DELETE',
    headers: rest.cabeceras(cfg.clave, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefixes: sobran })
  });
  if (!r.ok) { console.error('respaldo: no se pudieron borrar los respaldos viejos (' + r.status + ')'); return 0; }
  return sobran.length;
}

/* ------------------------------- crear un respaldo en la nube ------------------------------- */
let enCurso = null;
const intento = { fecha: null, resultado: '', detalle: '' };

async function crearNube(opciones) {
  if (enCurso) return enCurso;
  const o = opciones || {};
  enCurso = (async function () {
    const cfg = config();
    if (!cfg.url || !cfg.clave) throw falla('Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY.');
    try {
      await asegurarBucketPrivado(cfg);
      const datos = await leerTodo(cfg);
      let r = armar(datos);
      if (r.buffer.length > LIMITE_ZIP_NUBE) r = armar(datos, { sinFotos: true });
      if (r.buffer.length > LIMITE_ZIP_NUBE) throw falla('El respaldo pesa ' + Math.round(r.buffer.length / 1048576) + ' MB y no cabe en el almacén (máximo 45 MB).');

      const lista = await listar(cfg);
      if (!o.forzar && lista.length && lista[0].name.slice(-12, -4) === r.huella.slice(0, 8)) {
        intento.fecha = new Date().toISOString(); intento.resultado = 'sin-cambios'; intento.detalle = lista[0].name;
        return { estado: 'sin-cambios', nombre: lista[0].name, conteo: r.conteo, avisos: r.avisos };
      }
      // Si ya existe uno con el mismo nombre (mismo minuto y mismos datos), no hay nada nuevo que guardar.
      if (lista.some(function (x) { return x.name === r.nombre; })) {
        intento.fecha = new Date().toISOString(); intento.resultado = 'sin-cambios'; intento.detalle = r.nombre;
        return { estado: 'sin-cambios', nombre: r.nombre, conteo: r.conteo, avisos: r.avisos };
      }
      const res = await rest.pedir(cfg.url + '/storage/v1/object/' + BUCKET + '/' + r.nombre, {
        method: 'POST',
        headers: rest.cabeceras(cfg.clave, { 'Content-Type': 'application/zip', 'x-upsert': 'false' }),
        body: r.buffer,
        plazo: 120000
      });
      if (!res.ok) throw falla('No se pudo guardar el respaldo en Supabase (' + res.status + '): ' + (await res.text()).slice(0, 160));
      const quitados = await podar(cfg, [{ name: r.nombre }].concat(lista));
      intento.fecha = new Date().toISOString(); intento.resultado = 'creado'; intento.detalle = r.nombre;
      return { estado: 'creado', nombre: r.nombre, bytes: r.buffer.length, conteo: r.conteo, avisos: r.avisos, retirados: quitados };
    } catch (err) {
      intento.fecha = new Date().toISOString(); intento.resultado = 'error';
      // Sin el cuerpo crudo que devuelve Supabase (es JSON técnico): el panel lo enseña tal cual.
      intento.detalle = err.motivo || (/^Supabase respondió/.test(err.message) ? 'Supabase respondió con un error.' : 'No hay conexión con Supabase.');
      throw err;
    }
  })();
  try { return await enCurso; } finally { enCurso = null; }
}

/* Para el panel: qué hay guardado y qué pasó la última vez. */
async function estado() {
  const cfg = config();
  const e = { activo: disponible(), mantiene: MANTENER, cantidad: 0, ultimo: null, intento: Object.assign({}, intento), problema: '' };
  if (!e.activo) { e.problema = 'Faltan las claves de Supabase en el servidor.'; return e; }
  try {
    const info = await infoBucket(cfg);
    if (!info) { e.problema = ''; e.sinAlmacen = true; return e; }
    if (info.public !== false) { e.problema = 'El almacén de respaldos es PÚBLICO. Ponlo en privado en Supabase (Storage → respaldos → Edit bucket).'; return e; }
    const lista = await listar(cfg);
    e.cantidad = lista.length;
    if (lista[0]) e.ultimo = { nombre: lista[0].name, fecha: lista[0].created_at || lista[0].updated_at || null, bytes: lista[0].metadata && lista[0].metadata.size || null };
  } catch (err) {
    e.problema = 'No se pudo consultar Supabase: ' + (err.motivo || err.message);
  }
  return e;
}

/* Una copia completa AHORA, para descargar (no se guarda en la nube). */
async function descargable() {
  if (!disponible()) throw falla('Faltan las claves de Supabase en el servidor.');
  const datos = await leerTodo();
  const r = armar(datos);
  return r;
}

/* ------------------------------- el automático ------------------------------- */
let temporizador = null;
function iniciarAutomatico(opc) {
  const o = opc || {};
  if (temporizador || !disponible() || process.env.RESPALDO_AUTOMATICO === 'no') return false;
  const tick = function () {
    crearNube().then(function (r) {
      console.log('respaldo automático: ' + r.estado + (r.nombre ? ' (' + r.nombre + ')' : ''));
    }).catch(function (err) {
      console.error('respaldo automático: FALLÓ: ' + (err.motivo || err.message));
    });
  };
  const primero = setTimeout(tick, o.primeraEspera === undefined ? 90 * 1000 : o.primeraEspera);
  temporizador = setInterval(tick, o.cadaMs || CADA_MS);
  if (primero.unref) primero.unref();
  if (temporizador.unref) temporizador.unref();
  return true;
}

/* ------------------------------- restaurar ------------------------------- */
const TIPOS_FOTO = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', avif: 'image/avif' };

/* Lee y VALIDA un zip de respaldo. Devuelve lo que contiene o lanza un error claro. */
function abrir(buffer) {
  const entradas = zip.leerZip(buffer);
  const por = new Map(entradas.map(function (e) { return [e.nombre, e.datos]; }));
  if (!por.has('manifest.json')) throw falla('No es un respaldo de Waterman: falta manifest.json.');
  let manifest;
  try { manifest = JSON.parse(por.get('manifest.json').toString('utf8')); } catch (e) { throw falla('manifest.json está dañado.'); }
  if (manifest.version !== 1) throw falla('Este respaldo es de una versión que este programa no conoce (' + manifest.version + ').');
  (manifest.archivos || []).forEach(function (a) {
    const d = por.get(a.nombre);
    if (!d) throw falla('El respaldo está incompleto: falta ' + a.nombre + '.');
    if (sha(d) !== a.sha256) throw falla('El respaldo está dañado o fue modificado: ' + a.nombre + ' no coincide con su huella.');
  });
  let contenido, medios;
  try { contenido = JSON.parse(por.get('contenido.json').toString('utf8')); medios = JSON.parse(por.get('medios.json').toString('utf8')); } catch (e) { throw falla('Los datos del respaldo no se pueden leer.'); }
  if (!Array.isArray(contenido) || !Array.isArray(medios)) throw falla('Los datos del respaldo no tienen el formato esperado.');
  contenido.forEach(function (f) {
    if (!f || typeof f.clave !== 'string' || !f.clave || f.clave.length > 200) throw falla('Hay una fila de texto sin nombre válido en el respaldo.');
    ['es', 'de', 'en'].forEach(function (i) { if (f[i] != null && typeof f[i] !== 'string') throw falla('El texto ' + f.clave + ' (' + i + ') no es válido.'); });
    if (f.tipo !== 'texto' && f.tipo !== 'html') throw falla('El texto ' + f.clave + ' tiene un tipo no válido.');
  });
  medios.forEach(function (m) { if (!m || !RE_FOTO.test(String(m.ruta))) throw falla('Hay una foto con ruta no válida en el respaldo: ' + String(m && m.ruta).slice(0, 60)); });
  const fotos = [];
  por.forEach(function (datos, nombre) {
    if (!nombre.startsWith('fotos/')) return;
    const ruta = nombre.slice(6);
    if (!RE_FOTO.test(ruta)) throw falla('El respaldo trae una foto con nombre no permitido: ' + nombre.slice(0, 80));
    fotos.push({ ruta: ruta, datos: datos });
  });
  return { manifest: manifest, contenido: contenido, medios: medios, fotos: fotos };
}

const COLUMNAS = ['es', 'de', 'en', 'tipo', 'seccion', 'nota'];

/* Compara el respaldo con lo que hay ahora en Supabase. */
async function planDe(abierto, cfg) {
  const vivo = await rest.leerTodas(cfg.url, cfg.clave, 'contenido?select=clave,es,de,en,tipo,seccion,nota&order=clave');
  const mapa = new Map(vivo.map(function (f) { return [f.clave, f]; }));
  const plan = { nuevas: [], cambiadas: [], iguales: 0, soloAhora: 0, fotos: abierto.fotos.length, medios: abierto.medios.length };
  abierto.contenido.forEach(function (f) {
    const v = mapa.get(f.clave);
    if (!v) { plan.nuevas.push(f.clave); return; }
    const dif = COLUMNAS.filter(function (c) { return (v[c] || '') !== (f[c] || ''); });
    if (dif.length) plan.cambiadas.push({ clave: f.clave, columnas: dif }); else plan.iguales++;
    mapa.delete(f.clave);
  });
  plan.soloAhora = mapa.size; // existen ahora pero no en el respaldo: NO se tocan
  return plan;
}

/* Aplica el respaldo. `guardarPrevio(nombre, buffer)` recibe una copia de lo que hay AHORA, antes de escribir nada. */
async function restaurar(buffer, opc) {
  const o = opc || {};
  const cfg = o.cfg || config();
  if (!cfg.url || !cfg.clave) throw falla('Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY.');
  const abierto = abrir(buffer);
  const plan = await planDe(abierto, cfg);
  if (!o.aplicar) return { aplicado: false, plan: plan, manifest: abierto.manifest };

  if (o.guardarPrevio) {
    const previo = armar(await leerTodo(cfg));
    await o.guardarPrevio(previo.nombre.replace(/^respaldo-/, 'respaldo-previo-'), previo.buffer);
  }
  const filas = abierto.contenido.map(function (f) {
    const fila = { clave: f.clave };
    COLUMNAS.forEach(function (c) { if (f[c] !== undefined) fila[c] = f[c]; });
    return fila;
  });
  for (let i = 0; i < filas.length; i += 200) await rest.subirFilas(cfg.url, cfg.clave, 'contenido', 'clave', filas.slice(i, i + 200));
  if (abierto.fotos.length) {
    const base = cfg.url + '/storage/v1/bucket';
    const ya = await rest.pedir(base + '/' + BUCKET_FOTOS, { headers: rest.cabeceras(cfg.clave) });
    if (!ya.ok) {
      const c = await rest.pedir(base, { method: 'POST', headers: rest.cabeceras(cfg.clave, { 'Content-Type': 'application/json' }), body: JSON.stringify({ id: BUCKET_FOTOS, name: BUCKET_FOTOS, public: true, file_size_limit: 8 * 1024 * 1024, allowed_mime_types: ['image/webp', 'image/png', 'image/jpeg'] }) });
      const t = await c.text();
      if (!c.ok && c.status !== 409 && t.indexOf('already exists') === -1) throw falla('No se pudo crear el almacén de fotos (' + c.status + ').');
    }
    for (const f of abierto.fotos) {
      const ext = f.ruta.split('.').pop().toLowerCase();
      const res = await rest.pedir(cfg.url + '/storage/v1/object/' + BUCKET_FOTOS + '/' + f.ruta, {
        method: 'POST', headers: rest.cabeceras(cfg.clave, { 'Content-Type': TIPOS_FOTO[ext] || 'application/octet-stream', 'x-upsert': 'true' }), body: f.datos, plazo: 60000
      });
      if (!res.ok) throw falla('No se pudo subir la foto ' + f.ruta + ' (' + res.status + '): ' + (await res.text()).slice(0, 120));
    }
  }
  if (abierto.medios.length) await rest.subirFilas(cfg.url, cfg.clave, 'medios', 'ruta', abierto.medios.map(function (m) { return { ruta: m.ruta, subido: m.subido }; }));
  return { aplicado: true, plan: plan, manifest: abierto.manifest, escritas: filas.length, fotos: abierto.fotos.length };
}

module.exports = { disponible, leerTodo, armar, crearNube, estado, descargable, iniciarAutomatico, abrir, restaurar, planDe, csv, BUCKET, MANTENER, RE_NOMBRE };
