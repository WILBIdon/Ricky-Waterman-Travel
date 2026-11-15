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
const rest = require('../lib/supabase-rest');

// .trim(): al pegar una clave es fácil arrastrar un espacio o un salto de
// línea. Un salto de línea rompe fetch con "invalid header value", y el
// mensaje no diría en absoluto que el problema es un carácter sobrante.
const URL_SB = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const SERVICIO = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const ANON = (process.env.SUPABASE_ANON_KEY || '').trim();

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
    // rest.cabeceras manda Bearer solo con las claves antiguas (JWT); las
    // nuevas sb_… van solo en apikey. Ver lib/supabase-rest.js.
    headers: rest.cabeceras(clave, o.headers),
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
  // Qué generación de clave es, y si es la que toca en cada variable.
  function describir(nombre, clave, prefijoNuevo, nombreAntiguo) {
    const tipo = rest.tipoDeClave(clave);
    if (tipo === 'nueva' && clave.startsWith(prefijoNuevo)) {
      ok(nombre + ' presente: clave nueva (' + prefijoNuevo + '…)');
    } else if (tipo === 'nueva') {
      mal(nombre + ' es una clave nueva pero del tipo equivocado: aquí va la que empieza por ' + prefijoNuevo);
    } else if (tipo === 'antigua') {
      ok(nombre + ' presente: clave antigua (' + nombreAntiguo + ', JWT). Funciona, pero Supabase la retira a finales de 2026');
    } else {
      mal(nombre + ' no tiene un formato conocido: debería empezar por ' + prefijoNuevo + ' (nueva) o por eyJ (antigua). ¿Se copió entera?');
    }
  }
  if (!SERVICIO) mal('falta SUPABASE_SERVICE_KEY (la secreta)');
  else describir('SUPABASE_SERVICE_KEY', SERVICIO, 'sb_secret_', 'service_role');
  if (!ANON) aviso('falta SUPABASE_ANON_KEY: no se podrán probar las políticas de seguridad');
  else describir('SUPABASE_ANON_KEY', ANON, 'sb_publishable_', 'anon');
  if (!URL_SB || !SERVICIO) {
    console.log('\nNo se puede seguir. Copia .env.ejemplo a .env y rellénalo.');
    process.exit(1);
  }
  // Si las claves están cruzadas, los pasos siguientes darían resultados
  // engañosos (leer funciona con la pública, escribir no). Mejor parar aquí.
  if (fallos) {
    console.log('\nNo se puede seguir: arregla primero las claves del .env.');
    console.log('La de Settings -> API Keys -> "Publishable key" va en SUPABASE_ANON_KEY;');
    console.log('la de "Secret keys" va en SUPABASE_SERVICE_KEY.');
    process.exit(1);
  }

  titulo('2. El proyecto responde');
  let r;
  try {
    r = await pedir(URL_SB + '/rest/v1/', SERVICIO);
    if (r.status === 401 || r.status === 403) {
      mal('el proyecto responde pero rechaza la clave secreta (' + r.status + '). ' +
        'Suele ser que se copió incompleta, o que es de otro proyecto.');
      process.exit(1);
    }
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
    // Se leen las filas y se cuenta aquí, en vez de preguntarle a PostgREST
    // por "nulo o cadena vacía". Esa consulta necesita una sintaxis que la
    // documentación no deja clara, y si se equivoca devuelve un 400 que
    // haría fallar el diagnóstico entero por una línea informativa.
    // leerTodas ya pagina y está probado; con 565 filas es una petición.
    const filas = await rest.leerTodas(URL_SB, SERVICIO, 'contenido?select=clave,de,en,es');
    ['de', 'en', 'es'].forEach(function (idioma) {
      const faltan = filas.filter(function (f) { return !(f[idioma] || '').trim(); }).length;
      console.log('          ' + idioma + ': faltan ' + faltan + ' de ' + filas.length);
    });
  }

  console.log('\n' + (fallos ? 'FALLOS: ' + fallos : 'Sin fallos') +
    (avisos ? ' · avisos: ' + avisos : ''));
  process.exit(fallos ? 1 : 0);
})().catch(function (err) {
  console.error('\nError inesperado: ' + err.message);
  process.exit(1);
});
