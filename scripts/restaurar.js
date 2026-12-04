/* Devuelve un respaldo (.zip) a Supabase.

   Uso:
     node --env-file=.env scripts/restaurar.js respaldo.zip             solo MUESTRA qué cambiaría
     node --env-file=.env scripts/restaurar.js respaldo.zip --aplicar   lo aplica

   Antes de escribir nada, con --aplicar guarda una copia de lo que hay AHORA en
   ./respaldos-locales/ (por si te arrepientes). Comprueba el archivo (huellas
   SHA-256) y se niega a seguir si está dañado, incompleto o manipulado.

   Qué hace: sube los textos del respaldo (solo pisa las columnas es/de/en/tipo/
   sección/nota de las claves que trae), las fotos cambiadas y su lista.
   Qué NO hace: no borra nada. Un texto que exista ahora y no esté en el
   respaldo se queda como está. */
'use strict';
const fs = require('fs');
const path = require('path');
const respaldo = require('../lib/respaldo');

const archivo = process.argv.slice(2).find(function (a) { return !a.startsWith('--'); });
const aplicar = process.argv.includes('--aplicar');

(async function () {
  if (!archivo) { console.error('Uso: node --env-file=.env scripts/restaurar.js respaldo.zip [--aplicar]'); process.exit(1); }
  if (!respaldo.disponible()) { console.error('Faltan SUPABASE_URL y SUPABASE_SERVICE_KEY.'); process.exit(1); }
  const buffer = fs.readFileSync(archivo);
  const r = await respaldo.restaurar(buffer, {
    aplicar: aplicar,
    guardarPrevio: async function (nombre, datos) {
      const carpeta = path.join(__dirname, '..', 'respaldos-locales');
      fs.mkdirSync(carpeta, { recursive: true });
      const destino = path.join(carpeta, nombre);
      fs.writeFileSync(destino, datos);
      console.log('Copia de lo que hay ahora, por si te arrepientes: ' + destino);
    }
  });
  const p = r.plan;
  console.log('Respaldo del ' + r.manifest.creado + ' — archivo correcto ✓');
  console.log('  Textos nuevos (no existen ahora):  ' + p.nuevas.length);
  console.log('  Textos distintos a los de ahora:   ' + p.cambiadas.length);
  console.log('  Textos iguales:                    ' + p.iguales);
  console.log('  Textos de ahora que no están en el respaldo (no se tocan): ' + p.soloAhora);
  console.log('  Fotos cambiadas incluidas:         ' + p.fotos);
  p.cambiadas.slice(0, 15).forEach(function (c) { console.log('    · ' + c.clave + '  (' + c.columnas.join(', ') + ')'); });
  if (p.cambiadas.length > 15) console.log('    … y ' + (p.cambiadas.length - 15) + ' más');
  if (!r.aplicado) console.log('\nNo se ha cambiado nada. Para aplicarlo, repite el comando con --aplicar.');
  else console.log('\n✓ Aplicado: ' + r.escritas + ' textos y ' + r.fotos + ' fotos.');
})().catch(function (err) {
  console.error('✗ ' + (err.motivo || err.message));
  process.exit(1);
});
