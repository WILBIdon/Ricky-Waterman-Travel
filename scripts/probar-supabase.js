/* Comprueba que Supabase está bien montado, ANTES y DESPUÉS de sembrar.

   Uso:  node --env-file=.env scripts/probar-supabase.js

   No escribe nada en la base. La prueba de escritura se hace con la clave
   pública sobre una clave que no existe: afecta a 0 filas, y lo único que
   interesa es si el servidor la rechaza.

   Dice, en orden:
     1. Si están las variables de entorno
     2. Si el proyecto responde
     3. Si la tabla `contenido` existe (si no, falta ejecutar el SQL)
     4. Cuántas filas hay y si cuadran con data/contenido.json
     5. Si las políticas de seguridad dejan LEER con la clave pública
     6. Si las políticas de seguridad IMPIDEN ESCRIBIR con la clave pública
        (con un INSERT de prueba que se borra solo si llega a pasar)
     7. Cuántas traducciones faltan por idioma */
'use strict';
const fs = require('fs');
const path = require('path');

const URL_SB = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SERVICIO = process.env.SUPABASE_SERVICE_KEY || '';
const ANON = process.env.SUPABASE_ANON_KEY || '';

let fallos = 0;
let avisos = 0;
function ok(m) { console.log('  OK      ' + m); }
function mal(m) { console.log('  FALLO   ' + m); fallos++; }
function aviso(m) { console.log('  AVISO   ' + m); avisos++; }
function titulo(m) { console.log('\n' + m); }

async function pedir(url, clave, opciones) {
  const o = opciones || {};
  const res = await fetch(url, {
    method: o.method || 'GET',
    headers: Object.assign({
      apikey: clave,
      Authorization: 'Bearer ' + clave,
      Accept: 'application/json'
    }, o.headers || {}),
    body: o.body,
    // Sin plazo, una conexión que se queda a medias cuelga el diagnóstico entero.
    signal: AbortSignal.timeout(10000)
  });
  const texto = await res.text();
  let cuerpo = null;
  try { cuerpo = texto ? JSON.parse(texto) : null; } catch (e) { cuerpo = texto; }
  return { status: res.status, ok: res.ok, cuerpo: cuerpo, cabeceras: res.headers };
}

(async function () {
  titulo('1. Variables de entorno');
  if (!URL_SB) mal('falta SUPABASE_URL');
  else ok('SUPABASE_URL = ' + URL_SB);
  if (!SERVICIO) mal('falta SUPABASE_SERVICE_KEY (la secreta)');
  else ok('SUPABASE_SERVICE_KEY presente (' + SERVICIO.length + ' caracteres)');
  if (!ANON) aviso('falta SUPABASE_ANON_KEY: no se podrán probar las políticas de seguridad');
  else ok('SUPABASE_ANON_KEY presente (' + ANON.length + ' caracteres)');
  if (!URL_SB || !SERVICIO) {
    console.log('\nNo se puede seguir. Copia .env.ejemplo a .env y rellénalo.');
    process.exit(1);
  }

  titulo('2. El proyecto responde');
  let r;
  try {
    r = await pedir(URL_SB + '/rest/v1/', SERVICIO);
    ok('respondió con ' + r.status);
  } catch (err) {
    mal('no se pudo conectar: ' + err.message);
    console.log('\nRevisa que la URL sea la del proyecto y que haya internet.');
    process.exit(1);
  }

  titulo('3. La tabla `contenido` existe');
  r = await pedir(URL_SB + '/rest/v1/contenido?select=clave&limit=1', SERVICIO);
  if (r.status === 404 || (r.cuerpo && r.cuerpo.code === '42P01')) {
    mal('la tabla no existe todavía');
    console.log('\n  -> Falta ejecutar supabase/01-esquema.sql en el SQL Editor de Supabase.');
    process.exit(1);
  } else if (!r.ok) {
    mal('respondió ' + r.status + ': ' + JSON.stringify(r.cuerpo).slice(0, 200));
    process.exit(1);
  } else {
    ok('la tabla responde');
  }

  titulo('4. Cuántas filas hay');
  r = await pedir(URL_SB + '/rest/v1/contenido?select=clave', SERVICIO, {
    headers: { Prefer: 'count=exact', Range: '0-0' }
  });
  const rango = r.cabeceras.get('content-range') || '';
  const enBase = Number((rango.split('/')[1] || '0'));
  const delRepo = Object.keys(
    JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'contenido.json'), 'utf8'))
  ).length;
  console.log('          en la base: ' + enBase + ' · en el repo: ' + delRepo);
  if (enBase === 0) {
    aviso('la base está vacía: falta sembrarla con scripts/sembrar-supabase.js');
  } else if (enBase < delRepo) {
    aviso('faltan ' + (delRepo - enBase) + ' claves por sembrar');
  } else if (enBase > delRepo) {
    aviso('hay ' + (enBase - delRepo) + ' claves en la base que ya no están en el repo');
  } else {
    ok('cuadran');
  }

  titulo('5. Leer con la clave pública (debe PODER)');
  if (!ANON) {
    aviso('sin SUPABASE_ANON_KEY no se puede probar');
  } else {
    r = await pedir(URL_SB + '/rest/v1/contenido?select=clave&limit=1', ANON);
    if (r.ok) ok('la clave pública puede leer, como debe ser');
    else mal('la clave pública NO puede leer (' + r.status + '): la web no podrá mostrar textos desde el navegador');
  }

  titulo('6. Escribir con la clave pública (NO debe poder)');
  if (!ANON) {
    aviso('sin SUPABASE_ANON_KEY no se puede probar');
  } else {
    // Se prueba con un INSERT, no un PATCH. Un PATCH sobre una fila que no
    // existe afecta 0 filas tanto si las políticas bloquean como si no —
    // Postgres filtra en silencio, PostgREST responde 2xx igual, y la prueba
    // no distinguiría los dos casos (así estaba antes: daba "FALLO" incluso
    // con las políticas bien puestas). Un INSERT sí evalúa el WITH CHECK
    // aunque no haya ninguna fila visible, así que si las políticas bloquean
    // da 401/403 de verdad, y si no, inserta y hay que borrarlo.
    const claveDePrueba = '__prueba_rls_' + Date.now() + '__';
    r = await pedir(URL_SB + '/rest/v1/contenido', ANON, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ clave: claveDePrueba, es: 'prueba de seguridad, se borra sola' })
    });
    if (r.status === 401 || r.status === 403) {
      ok('la clave pública NO puede escribir (' + r.status + '), como debe ser');
    } else if (r.ok) {
      mal('LA CLAVE PÚBLICA PUEDE ESCRIBIR. Cualquiera con la clave del navegador ' +
        'podría reescribir los textos de la web. Revisa las políticas RLS del SQL.');
      // Se limpia con la clave de servicio, que sí puede borrar.
      const limpieza = await pedir(URL_SB + '/rest/v1/contenido?clave=eq.' + claveDePrueba, SERVICIO, {
        method: 'DELETE', headers: { Prefer: 'return=minimal' }
      });
      console.log('          (fila de prueba borrada: ' + (limpieza.ok ? 'sí' : 'NO, bórrala a mano: ' + claveDePrueba) + ')');
    } else {
      aviso('respuesta inesperada ' + r.status + ': ' + JSON.stringify(r.cuerpo).slice(0, 160));
    }
  }

  titulo('7. Traducciones que faltan');
  if (enBase === 0) {
    console.log('          (la base está vacía)');
  } else {
    for (const idioma of ['de', 'en', 'es']) {
      const q = URL_SB + '/rest/v1/contenido?select=clave&or=(' + idioma + '.is.null,' + idioma + '.eq.)';
      const rr = await pedir(q, SERVICIO, { headers: { Prefer: 'count=exact', Range: '0-0' } });
      const n = Number(((rr.cabeceras.get('content-range') || '').split('/')[1] || '0'));
      console.log('          ' + idioma + ': faltan ' + n + ' de ' + enBase);
    }
  }

  console.log('\n' + (fallos ? 'FALLOS: ' + fallos : 'Sin fallos') +
    (avisos ? ' · avisos: ' + avisos : ''));
  process.exit(fallos ? 1 : 0);
})().catch(function (err) {
  console.error('\nError inesperado: ' + err.message);
  process.exit(1);
});
