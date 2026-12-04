/* Copia COMPLETA a un archivo .zip en tu ordenador: los textos y las fotos
   cambiadas (lo que vive en Supabase) + el código entero con todo su historial
   (un "git bundle", que se restaura con `git clone archivo.bundle`).

   Uso:
     node --env-file=.env scripts/respaldo-completo.js
     node --env-file=.env scripts/respaldo-completo.js --salida ~/Documentos/respaldos
     ... --sin-codigo    no incluye el código (solo lo de Supabase)

   Las claves NO van en la copia. Se guarda en ./respaldos-locales/ (ignorada
   por git, igual que cualquier .zip) si no se indica otra carpeta. */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const respaldo = require('../lib/respaldo');

function opcion(nombre) {
  const i = process.argv.indexOf(nombre);
  return i !== -1 ? process.argv[i + 1] : '';
}

(async function () {
  if (!respaldo.disponible()) {
    console.error('Faltan SUPABASE_URL y SUPABASE_SERVICE_KEY (usa: node --env-file=.env scripts/respaldo-completo.js).');
    process.exit(1);
  }
  const carpeta = path.resolve(opcion('--salida') || path.join(__dirname, '..', 'respaldos-locales'));
  const extra = [];
  if (!process.argv.includes('--sin-codigo')) {
    const g = spawnSync('git', ['bundle', 'create', '-', '--all'], { cwd: path.join(__dirname, '..'), maxBuffer: 1024 * 1024 * 1024 });
    if (g.status === 0 && g.stdout.length) extra.push({ nombre: 'codigo/repositorio.bundle', datos: g.stdout });
    else console.error('Aviso: no se pudo incluir el código (¿git instalado y esta carpeta es el repositorio?). Sigo sin él.');
  }
  console.log('Leyendo Supabase…');
  const datos = await respaldo.leerTodo();
  const r = respaldo.armar(datos, { extra: extra });
  fs.mkdirSync(carpeta, { recursive: true });
  const destino = path.join(carpeta, r.nombre.replace(/^respaldo-/, 'respaldo-completo-'));
  fs.writeFileSync(destino, r.buffer);
  console.log('✓ ' + destino);
  console.log('  ' + r.conteo.contenido + ' textos, ' + r.conteo.medios + ' fotos cambiadas (' + r.conteo.fotos + ' archivos), ' + (extra.length ? 'con código' : 'sin código') + ', ' + (r.buffer.length / 1048576).toFixed(1) + ' MB');
  r.avisos.forEach(function (a) { console.log('  ⚠ ' + a); });
})().catch(function (err) {
  console.error('✗ ' + (err.motivo || err.message));
  process.exit(1);
});
