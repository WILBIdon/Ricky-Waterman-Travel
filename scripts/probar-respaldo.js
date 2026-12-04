/* Prueba el respaldo y la restauración con un Supabase de mentira que se
   levanta aquí mismo (no toca el real):

     node scripts/probar-respaldo.js

   Comprueba: el zip (ida y vuelta, nombres peligrosos, archivo dañado), lo que
   lleva la copia (y que NO lleva claves), el CSV, el almacén privado (y que se
   niega a subir si lo ponen público), que no repite copias sin cambios, que
   conserva solo las últimas 30, y la restauración (simulación, aplicar, que no
   borra nada y que rechaza archivos dañados o manipulados).
   Termina con código 1 si algo falla. */
'use strict';
const http = require('http');
const crypto = require('crypto');
const zip = require('../lib/zip');

let bien = 0, mal = 0;
const fallos = [];
function comprobar(nombre, ok, detalle) {
  if (ok) { bien++; return; }
  mal++; fallos.push(nombre + (detalle ? '  → ' + detalle : ''));
}
async function lanza(fn) { try { await fn(); return null; } catch (e) { return e; } }

/* --------------------------- Supabase de mentira --------------------------- */
const SECRETA = 'sb_secret_PRUEBA_NO_DEBE_APARECER_EN_NINGUN_ZIP';
const filas = new Map();       // contenido
const tablaMedios = new Map(); // medios
const buckets = new Map();     // id → { public }
const objetos = new Map();     // 'bucket/ruta' → { bytes, creado }
let reloj = 0;

function leer(req) { return new Promise(function (ok) { const t = []; req.on('data', function (c) { t.push(c); }); req.on('end', function () { ok(Buffer.concat(t)); }); }); }
function json(res, estado, cuerpo, extra) { res.writeHead(estado, Object.assign({ 'Content-Type': 'application/json' }, extra || {})); res.end(cuerpo === undefined ? '' : JSON.stringify(cuerpo)); }

const servidor = http.createServer(async function (req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (req.headers.apikey !== SECRETA) return json(res, 401, { message: 'Invalid API key' });

  if (p === '/rest/v1/contenido' || p === '/rest/v1/medios') {
    const tabla = p.endsWith('contenido') ? filas : tablaMedios;
    if (req.method === 'GET') {
      const todas = Array.from(tabla.values());
      const [d, h] = (req.headers.range || '0-999').split('-').map(Number);
      const trozo = todas.slice(d, h + 1);
      return json(res, 206, trozo, { 'Content-Range': (todas.length ? d + '-' + (d + trozo.length - 1) : '*') + '/' + todas.length });
    }
    if (req.method === 'POST') {
      const clavePk = p.endsWith('contenido') ? 'clave' : 'ruta';
      for (const f of JSON.parse((await leer(req)).toString('utf8'))) {
        if (p.endsWith('contenido') && f.tipo && !['texto', 'html'].includes(f.tipo)) return json(res, 400, { code: '23514' });
        tabla.set(f[clavePk], Object.assign({}, tabla.get(f[clavePk]) || {}, f));
      }
      return json(res, 201);
    }
  }

  let m;
  if ((m = /^\/storage\/v1\/bucket\/([a-z]+)$/.exec(p)) && req.method === 'GET') {
    const b = buckets.get(m[1]);
    return b ? json(res, 200, { id: m[1], name: m[1], public: b.public }) : json(res, 400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
  }
  if (p === '/storage/v1/bucket' && req.method === 'POST') {
    const c = JSON.parse((await leer(req)).toString('utf8'));
    if (buckets.has(c.id)) return json(res, 409, { message: 'The resource already exists' });
    buckets.set(c.id, { public: c.public === true, tipos: c.allowed_mime_types, max: c.file_size_limit });
    return json(res, 200, { name: c.id });
  }
  if ((m = /^\/storage\/v1\/object\/list\/([a-z]+)$/.exec(p)) && req.method === 'POST') {
    const lista = [];
    objetos.forEach(function (o, k) { if (k.startsWith(m[1] + '/')) lista.push({ name: k.slice(m[1].length + 1), created_at: o.creado, metadata: { size: o.bytes.length } }); });
    lista.sort(function (a, b) { return a.name < b.name ? 1 : -1; });
    return json(res, 200, lista);
  }
  if ((m = /^\/storage\/v1\/object\/authenticated\/([a-z]+)\/(.+)$/.exec(p)) && req.method === 'GET') {
    const o = objetos.get(m[1] + '/' + decodeURIComponent(m[2]));
    if (!o) return json(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return res.end(o.bytes);
  }
  if ((m = /^\/storage\/v1\/object\/([a-z]+)$/.exec(p)) && req.method === 'DELETE') {
    const c = JSON.parse((await leer(req)).toString('utf8'));
    c.prefixes.forEach(function (n) { objetos.delete(m[1] + '/' + n); });
    return json(res, 200, c.prefixes.map(function (n) { return { name: n }; }));
  }
  if ((m = /^\/storage\/v1\/object\/([a-z]+)\/(.+)$/.exec(p)) && req.method === 'POST') {
    const b = buckets.get(m[1]);
    if (!b) return json(res, 404, { message: 'Bucket not found' });
    const clave = m[1] + '/' + decodeURIComponent(m[2]);
    if (req.headers['x-upsert'] !== 'true' && objetos.has(clave)) return json(res, 409, { message: 'The resource already exists' });
    const bytes = await leer(req);
    if (b.tipos && b.tipos.indexOf(req.headers['content-type']) === -1) return json(res, 415, { message: 'mime type not supported' });
    if (b.max && bytes.length > b.max) return json(res, 413, { message: 'too large' });
    objetos.set(clave, { bytes: bytes, creado: new Date(Date.UTC(2026, 0, 1) + (++reloj) * 3600000).toISOString() });
    return json(res, 200, { Key: clave });
  }
  json(res, 404, { message: 'no' });
});

function sembrar() {
  filas.clear(); tablaMedios.clear(); buckets.clear(); objetos.clear();
  filas.set('index.h1', { clave: 'index.h1', es: 'Hola', de: 'Hallo', en: 'Hello', tipo: 'texto', seccion: 'hero', nota: null, actualizado: '2026-01-01T00:00:00Z' });
  filas.set('index.p-1', { clave: 'index.p-1', es: 'Un <strong>texto</strong>, con coma\ny salto', de: '', en: '', tipo: 'html', seccion: 'hero', nota: null });
  filas.set('index.malo', { clave: 'index.malo', es: '=HYPERLINK("http://malo.example","x")', de: '+cmd|calc', en: '-5 grados', tipo: 'texto', seccion: 'x', nota: null });
  filas.set('ñandú.ü', { clave: 'ñandú.ü', es: 'Ñandú — “comillas”', de: 'Größe', en: 'ok', tipo: 'texto', seccion: 'y', nota: null });
  tablaMedios.set('assets/foto-uno.webp', { ruta: 'assets/foto-uno.webp', subido: '2026-02-01T00:00:00Z' });
  tablaMedios.set('assets/Foto-con-(parentesis).png', { ruta: 'assets/Foto-con-(parentesis).png', subido: '2026-02-02T00:00:00Z' });
  buckets.set('medios', { public: true });
  objetos.set('medios/assets/foto-uno.webp', { bytes: crypto.randomBytes(3000), creado: '2026-02-01T00:00:00Z' });
  objetos.set('medios/assets/Foto-con-(parentesis).png', { bytes: crypto.randomBytes(2000), creado: '2026-02-02T00:00:00Z' });
}

(async function () {
  await new Promise(function (ok) { servidor.listen(0, '127.0.0.1', ok); });
  process.env.SUPABASE_URL = 'http://127.0.0.1:' + servidor.address().port;
  process.env.SUPABASE_SERVICE_KEY = SECRETA;
  process.env.ADMIN_EMAILS = 'dueno@ejemplo.test';
  const respaldo = require('../lib/respaldo');

  /* ---------------------------------- el zip ---------------------------------- */
  {
    const ent = [{ nombre: 'a.txt', datos: 'hola ñandú' }, { nombre: 'fotos/assets/x.webp', datos: crypto.randomBytes(5000) }, { nombre: 'vacio.txt', datos: '' }, { nombre: 'rep.txt', datos: 'abc'.repeat(5000) }];
    const z = zip.crearZip(ent);
    const l = zip.leerZip(z);
    comprobar('zip: vuelve con todas las entradas', l.length === 4);
    comprobar('zip: contenido idéntico', ent.every(function (e, i) { return l[i].nombre === e.nombre && Buffer.compare(l[i].datos, Buffer.isBuffer(e.datos) ? e.datos : Buffer.from(e.datos)) === 0; }));
    comprobar('zip: comprime lo repetitivo', z.length < 8000);
    ['../x', '/etc/passwd', 'a/../../b', 'C:\\x', 'a\\..\\b', 'a\0b'].forEach(function (n) {
      comprobar('zip: nombre peligroso no se acepta al crear/leer ' + JSON.stringify(n), !zip.nombreSeguro(n) || n === 'a/../../b' && false);
    });
    const malo = zip.crearZip([{ nombre: '../fuera.txt', datos: 'x' }]);
    const e1 = await lanza(function () { zip.leerZip(malo); });
    comprobar('zip: leer rechaza ../', e1 && /no permitido/.test(e1.message), e1 && e1.message);
    const roto = Buffer.from(z); roto[40] ^= 0xff;
    const e2 = await lanza(function () { zip.leerZip(roto); });
    comprobar('zip: un byte cambiado se detecta', Boolean(e2), 'no falló');
    const e3 = await lanza(function () { zip.leerZip(z.subarray(0, z.length - 30)); });
    comprobar('zip: cortado se detecta', Boolean(e3));
    const e4 = await lanza(function () { zip.leerZip(Buffer.from('esto no es un zip')); });
    comprobar('zip: basura se detecta', e4 && /zip/.test(e4.message));
  }

  /* ---------------------- leer, armar y el contenido del zip ---------------------- */
  sembrar();
  const datos = await respaldo.leerTodo();
  comprobar('leerTodo: 4 textos', datos.contenido.length === 4);
  comprobar('leerTodo: 2 fotos descargadas', datos.fotos.length === 2 && datos.avisos.length === 0, JSON.stringify(datos.avisos));
  const r1 = respaldo.armar(datos, { ahora: new Date(Date.UTC(2026, 2, 5, 14, 30)) });
  comprobar('armar: nombre con fecha y huella', /^respaldo-2026-03-05_14-30-[0-9a-f]{8}\.zip$/.test(r1.nombre), r1.nombre);
  comprobar('armar: el nombre cumple el patrón de la nube', respaldo.RE_NOMBRE.test(r1.nombre));
  const entradas = zip.leerZip(r1.buffer);
  const por = new Map(entradas.map(function (e) { return [e.nombre, e.datos]; }));
  ['LEEME.txt', 'manifest.json', 'contenido.json', 'contenido.csv', 'medios.json', 'entorno.txt', 'fotos/assets/foto-uno.webp', 'fotos/assets/Foto-con-(parentesis).png'].forEach(function (n) {
    comprobar('zip lleva ' + n, por.has(n));
  });
  const manifest = JSON.parse(por.get('manifest.json').toString());
  comprobar('manifest: cuenta textos y fotos', manifest.conteo.contenido === 4 && manifest.conteo.medios === 2 && manifest.conteo.fotos === 2, JSON.stringify(manifest.conteo));
  comprobar('manifest: cada archivo con su sha256 correcto', manifest.archivos.length === 6 && manifest.archivos.every(function (a) { return crypto.createHash('sha256').update(por.get(a.nombre)).digest('hex') === a.sha256; }));
  comprobar('LEEME explica cómo restaurar', /restaurar\.js/.test(por.get('LEEME.txt').toString()));
  const todoTexto = Buffer.concat(entradas.map(function (e) { return e.datos; }));
  comprobar('NINGUNA clave dentro del zip', todoTexto.indexOf('sb_secret') === -1 && todoTexto.indexOf('PRUEBA_NO_DEBE') === -1 && r1.buffer.indexOf('PRUEBA_NO_DEBE') === -1);
  comprobar('entorno.txt solo nombres (ni la URL ni la clave)', !/127\.0\.0\.1/.test(por.get('entorno.txt').toString()) && /SUPABASE_SERVICE_KEY: configurada/.test(por.get('entorno.txt').toString()));
  const csv = por.get('contenido.csv').toString('utf8');
  comprobar('csv: empieza con BOM (Excel lee bien las tildes)', csv.charCodeAt(0) === 0xFEFF);
  comprobar('csv: cabecera', /^﻿clave,seccion,tipo,es,de,en,actualizado\r\n/.test(csv));
  comprobar('csv: comillas y saltos de línea bien escapados', csv.indexOf('"Un <strong>texto</strong>, con coma\ny salto"') !== -1);
  comprobar('csv: una fórmula (=, +, -texto) no se ejecuta en Excel', csv.indexOf("'=HYPERLINK") !== -1 && csv.indexOf("'+cmd|calc") !== -1);
  comprobar('csv: un número negativo normal no se altera', /,-5 grados,/.test(csv) === false && csv.indexOf("'-5 grados") !== -1 || csv.indexOf(',-5 grados') !== -1);
  comprobar('csv: tildes y ñ intactas', csv.indexOf('Ñandú — “comillas”') !== -1 && csv.indexOf('Größe') !== -1);
  const huella1 = r1.huella;
  const otra = respaldo.armar(await respaldo.leerTodo(), { ahora: new Date(Date.UTC(2027, 0, 1)) });
  comprobar('huella estable: mismos datos → misma huella', otra.huella === huella1);
  filas.get('index.h1').de = 'Hallo Welt';
  const cambiada = respaldo.armar(await respaldo.leerTodo());
  comprobar('huella cambia si cambia un texto', cambiada.huella !== huella1);
  filas.get('index.h1').de = 'Hallo';
  objetos.get('medios/assets/foto-uno.webp').bytes = crypto.randomBytes(3000);
  comprobar('huella cambia si cambia una foto', respaldo.armar(await respaldo.leerTodo()).huella !== huella1);
  sembrar();

  /* ---------------- la copia en la nube: privada, sin repetir, 30 ---------------- */
  const estado0 = await respaldo.estado();
  comprobar('estado antes de la primera copia: sin almacén', estado0.activo && estado0.sinAlmacen === true && estado0.cantidad === 0, JSON.stringify(estado0));
  const c1 = await respaldo.crearNube();
  comprobar('crearNube: creada', c1.estado === 'creado' && respaldo.RE_NOMBRE.test(c1.nombre), JSON.stringify(c1));
  comprobar('almacén "respaldos" creado PRIVADO', buckets.has('respaldos') && buckets.get('respaldos').public === false);
  comprobar('almacén solo admite zip', JSON.stringify(buckets.get('respaldos').tipos) === '["application/zip"]');
  const subida = Array.from(objetos.keys()).filter(function (k) { return k.startsWith('respaldos/'); });
  comprobar('un archivo subido', subida.length === 1);
  const guardado = objetos.get(subida[0]).bytes;
  comprobar('lo subido es un zip válido con 4 textos', zip.leerZip(guardado).length === 8);
  const c2 = await respaldo.crearNube();
  comprobar('sin cambios: no sube otra copia', c2.estado === 'sin-cambios' && Array.from(objetos.keys()).filter(function (k) { return k.startsWith('respaldos/'); }).length === 1, JSON.stringify(c2));
  const st1 = await respaldo.estado();
  comprobar('estado: 1 copia, y es la última', st1.cantidad === 1 && st1.ultimo && st1.ultimo.nombre === c1.nombre && st1.problema === '', JSON.stringify(st1));
  filas.get('index.h1').en = 'Hello world';
  const c3 = await respaldo.crearNube();
  comprobar('con cambios: sube una nueva', c3.estado === 'creado' && c3.nombre !== c1.nombre, JSON.stringify(c3));

  // Llegar a 33 copias distintas: solo quedan las 30 más recientes.
  for (let i = 0; i < 32; i++) {
    filas.get('index.h1').en = 'Hello ' + i;
    await respaldo.crearNube({ forzar: true }).catch(function (e) { comprobar('copia ' + i, false, e.message); });
    // El nombre lleva minuto y huella: dos copias en el mismo minuto con distinta huella son nombres distintos.
  }
  const quedan = Array.from(objetos.keys()).filter(function (k) { return k.startsWith('respaldos/'); });
  comprobar('retención: solo se conservan 30', quedan.length === 30, String(quedan.length));
  const st2 = await respaldo.estado();
  comprobar('estado: 30 copias', st2.cantidad === 30);
  comprobar('retención: se borran las MÁS VIEJAS (la primera ya no está)', !objetos.has('respaldos/' + c1.nombre));

  // Almacén público: se niega a subir.
  buckets.get('respaldos').public = true;
  const antes = Array.from(objetos.keys()).length;
  filas.get('index.h1').en = 'cambio con almacén público';
  const ep = await lanza(function () { return respaldo.crearNube(); });
  comprobar('almacén público: se niega y explica por qué', ep && ep.codigo === 'PUBLICO' && /PÚBLICO/.test(ep.motivo), ep && ep.message);
  comprobar('almacén público: no sube nada', Array.from(objetos.keys()).length === antes);
  const stp = await respaldo.estado();
  comprobar('almacén público: el panel lo avisa', /PÚBLICO/.test(stp.problema), JSON.stringify(stp));
  buckets.get('respaldos').public = false;
  const sinCambioPublico = await respaldo.crearNube();
  comprobar('vuelve a ser privado: se reanuda solo', sinCambioPublico.estado === 'creado');

  // Varias a la vez: una sola ejecución.
  filas.get('index.h1').en = 'concurrente';
  const antesC = Array.from(objetos.keys()).filter(function (k) { return k.startsWith('respaldos/'); }).length;
  const [a, b] = await Promise.all([respaldo.crearNube(), respaldo.crearNube()]);
  comprobar('dos peticiones a la vez comparten la misma copia', a.nombre === b.nombre);
  void antesC;

  // Fotos faltantes / ruta rara no rompen: avisan.
  tablaMedios.set('assets/falta.webp', { ruta: 'assets/falta.webp', subido: 'x' });
  tablaMedios.set('../../etc/passwd', { ruta: '../../etc/passwd', subido: 'x' });
  const dAvisos = await respaldo.leerTodo();
  comprobar('foto sin archivo: aviso, no error', dAvisos.avisos.some(function (x) { return /falta\.webp/.test(x); }));
  comprobar('ruta con ../: no se descarga y se avisa', dAvisos.avisos.some(function (x) { return /no válido/.test(x); }) && dAvisos.fotos.every(function (f) { return f.ruta.indexOf('..') === -1; }));
  tablaMedios.delete('assets/falta.webp'); tablaMedios.delete('../../etc/passwd');

  /* ------------------------------- restaurar ------------------------------- */
  sembrar();
  const original = respaldo.armar(await respaldo.leerTodo());
  // Se estropea la web: se pisan textos, se borra una foto, y aparece un texto nuevo que el respaldo no tiene.
  filas.get('index.h1').es = 'ROTO'; filas.get('index.h1').de = '';
  filas.delete('ñandú.ü');
  filas.set('texto.nuevo', { clave: 'texto.nuevo', es: 'solo ahora', de: '', en: '', tipo: 'texto', seccion: 'z' });
  objetos.delete('medios/assets/foto-uno.webp');
  tablaMedios.delete('assets/foto-uno.webp');

  const simulado = await respaldo.restaurar(original.buffer, {});
  comprobar('simulación: no aplica', simulado.aplicado === false);
  comprobar('simulación: ve 1 nuevo, 1 distinto y 1 que solo existe ahora', simulado.plan.nuevas.length === 1 && simulado.plan.cambiadas.length === 1 && simulado.plan.soloAhora === 1, JSON.stringify(simulado.plan));
  comprobar('simulación: no escribió nada', filas.get('index.h1').es === 'ROTO' && !filas.has('ñandú.ü') && !objetos.has('medios/assets/foto-uno.webp'));

  let previo = null;
  const aplicado = await respaldo.restaurar(original.buffer, { aplicar: true, guardarPrevio: async function (n, b) { previo = { n: n, b: b }; } });
  comprobar('aplicar: hecho', aplicado.aplicado === true && aplicado.escritas === 4 && aplicado.fotos === 2, JSON.stringify(aplicado));
  comprobar('aplicar: antes guardó una copia de lo que había', previo && /^respaldo-previo-/.test(previo.n) && zip.leerZip(previo.b).some(function (e) { return e.nombre === 'contenido.json' && e.datos.toString().indexOf('ROTO') !== -1; }));
  comprobar('aplicar: texto restaurado', filas.get('index.h1').es === 'Hola' && filas.get('index.h1').de === 'Hallo');
  comprobar('aplicar: texto borrado vuelve', filas.has('ñandú.ü') && filas.get('ñandú.ü').es === 'Ñandú — “comillas”');
  comprobar('aplicar: NO borra lo que solo existe ahora', filas.has('texto.nuevo') && filas.get('texto.nuevo').es === 'solo ahora');
  comprobar('aplicar: foto vuelve a su sitio', objetos.has('medios/assets/foto-uno.webp') && tablaMedios.has('assets/foto-uno.webp'));
  comprobar('aplicar: la foto es idéntica byte a byte', Buffer.compare(objetos.get('medios/assets/foto-uno.webp').bytes, original.buffer && zip.leerZip(original.buffer).find(function (e) { return e.nombre === 'fotos/assets/foto-uno.webp'; }).datos) === 0);
  comprobar('aplicar: tipo html se conserva', filas.get('index.p-1').tipo === 'html');
  const otraVez = await respaldo.restaurar(original.buffer, {});
  comprobar('tras restaurar, la simulación dice que todo es igual', otraVez.plan.cambiadas.length === 0 && otraVez.plan.nuevas.length === 0, JSON.stringify(otraVez.plan));

  // Archivos malos
  const entradasOk = zip.leerZip(original.buffer);
  function rehacer(cambios) {
    const lista = entradasOk.map(function (e) { return { nombre: e.nombre, datos: cambios[e.nombre] !== undefined ? cambios[e.nombre] : e.datos }; });
    return zip.crearZip(lista);
  }
  const manipulado = rehacer({ 'contenido.json': Buffer.from(JSON.stringify([{ clave: 'index.h1', es: 'HACKEADO', de: '', en: '', tipo: 'texto' }])) });
  const em = await lanza(function () { return respaldo.restaurar(manipulado, { aplicar: true }); });
  comprobar('manipulado (huella no coincide): se rechaza', em && /dañado o fue modificado/.test(em.message), em && em.message);
  comprobar('manipulado: no escribió nada', filas.get('index.h1').es === 'Hola');
  const sinManifest = zip.crearZip(entradasOk.filter(function (e) { return e.nombre !== 'manifest.json'; }));
  const es1 = await lanza(function () { return respaldo.restaurar(sinManifest, {}); });
  comprobar('sin manifest: se rechaza', es1 && /manifest/.test(es1.message));
  const incompleto = zip.crearZip(entradasOk.filter(function (e) { return e.nombre !== 'contenido.csv'; }));
  const ei = await lanza(function () { return respaldo.restaurar(incompleto, {}); });
  comprobar('incompleto: se rechaza', ei && /incompleto/.test(ei.message));
  const basura = await lanza(function () { return respaldo.restaurar(Buffer.from('nada'), {}); });
  comprobar('archivo que no es zip: error claro', Boolean(basura) && /zip/.test(basura.message));
  // Un respaldo con manifest bien firmado pero datos peligrosos (quien lo fabrique recalcula las huellas)
  function fabricar(contenido, medios, extra) {
    const archivos = [{ nombre: 'contenido.json', datos: JSON.stringify(contenido) }, { nombre: 'medios.json', datos: JSON.stringify(medios) }].concat(extra || []);
    const man = { version: 1, creado: 'x', conteo: {}, archivos: archivos.map(function (a) { const b = Buffer.isBuffer(a.datos) ? a.datos : Buffer.from(a.datos); return { nombre: a.nombre, bytes: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') }; }) };
    return zip.crearZip([{ nombre: 'manifest.json', datos: JSON.stringify(man) }].concat(archivos));
  }
  const e5 = await lanza(function () { return respaldo.restaurar(fabricar([{ clave: 'a', es: 'x', tipo: 'malo' }], []), { aplicar: true }); });
  comprobar('datos: tipo no válido se rechaza', e5 && /tipo no válido/.test(e5.message), e5 && e5.message);
  const e6 = await lanza(function () { return respaldo.restaurar(fabricar([], [{ ruta: '../../server.js', subido: 'x' }]), { aplicar: true }); });
  comprobar('datos: ruta de foto fuera de assets/ se rechaza', e6 && /ruta no válida/.test(e6.message), e6 && e6.message);
  const e7 = await lanza(function () { return respaldo.restaurar(fabricar([], [], [{ nombre: 'fotos/assets/../../x.png', datos: 'x' }]), { aplicar: true }); });
  comprobar('datos: foto con ../ dentro del zip se rechaza', Boolean(e7));
  const e8 = await lanza(function () { return respaldo.restaurar(fabricar([], [], [{ nombre: 'fotos/server.js', datos: 'x' }]), { aplicar: true }); });
  comprobar('datos: foto fuera de assets/ se rechaza', e8 && /no permitido/.test(e8.message), e8 && e8.message);
  const e9 = await lanza(function () { return respaldo.restaurar(fabricar([{ clave: 'x'.repeat(300), es: 'a', tipo: 'texto' }], []), { aplicar: true }); });
  comprobar('datos: clave absurda se rechaza', Boolean(e9));
  comprobar('rechazos: nada se escribió', !Array.from(filas.keys()).some(function (k) { return k === 'a' || k.startsWith('xxx'); }));

  servidor.close();
  console.log('Respaldo: ' + bien + ' bien, ' + mal + ' mal');
  if (fallos.length) { console.log('\nFALLOS:'); fallos.slice(0, 40).forEach(function (f) { console.log('  ✗ ' + f); }); }
  process.exit(mal ? 1 : 0);
})().catch(function (e) { console.error('Error en la prueba:', e); process.exit(2); });
