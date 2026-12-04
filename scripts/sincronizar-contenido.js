/* Pone la tabla `contenido` de Supabase al día con data/contenido.json SIN
   pisar lo que Ricky ya haya editado desde el panel.

   Cuándo usarlo: justo DESPUÉS de desplegar una versión que cambió textos
   existentes, quitó claves o añadió traducciones. (Si se corre antes, la web
   vieja mostraría textos de claves que todavía no usa.)

   Por qué no basta con sembrar-supabase.js: ese script sobrescribe el español
   de todas las filas con el del repo, y borraría las ediciones de Ricky.

   Necesita la versión ANTERIOR del JSON para saber qué texto era "el de
   fábrica" de cada clave:
     git show <rama-o-commit-anterior>:data/contenido.json > /tmp/contenido.antes.json

   Uso (por defecto solo SIMULA y cuenta lo que haría):
     SUPABASE_URL=... SUPABASE_SERVICE_KEY=... \
       node scripts/sincronizar-contenido.js --antes /tmp/contenido.antes.json
     ... --aplicar    para escribir de verdad

   Reglas, por clave:
     - Falta en la base            -> se crea con todo (es, de, en, tipo, sección).
     - Español igual al del repo   -> nada.
     - Español = el de fábrica     -> se actualiza al nuevo (nadie lo había tocado).
     - Español distinto            -> SE CONSERVA (lo editó Ricky). Se avisa.
     - Alemán / inglés vacío       -> se rellena con el del repo.
     - Alemán / inglés = el de fábrica y el repo lo cambió -> se actualiza (nadie lo había tocado).
     - Alemán / inglés distinto    -> SE CONSERVA (lo escribió o corrigió Ricky).
     - tipo y sección              -> siempre los del repo (los marca la plantilla).
     - Clave que ya no existe      -> se borra solo si nadie la había tocado
                                      (español de fábrica y sin alemán/inglés);
                                      si no, se deja y se avisa. */
'use strict';
const fs = require('fs');
const path = require('path');
const rest = require('../lib/supabase-rest');

const RUTA_JSON = path.join(__dirname, '..', 'data', 'contenido.json');
const URL_SB = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const CLAVE_SB = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const APLICAR = process.argv.includes('--aplicar');
const iAntes = process.argv.indexOf('--antes');
const RUTA_ANTES = iAntes > -1 ? process.argv[iAntes + 1] : '';
const LOTE = 100;

function salir(msg) { console.error(msg); process.exit(1); }
if (!URL_SB || !CLAVE_SB) salir('Faltan SUPABASE_URL y SUPABASE_SERVICE_KEY (Supabase -> Settings -> API Keys).');
if (CLAVE_SB.startsWith('sb_publishable_')) salir('SUPABASE_SERVICE_KEY tiene la clave PÚBLICA; hace falta la secreta (sb_secret_…).');
if (!RUTA_ANTES || !fs.existsSync(RUTA_ANTES)) {
  salir('Falta --antes <archivo> con el contenido.json de la versión anterior.\n' +
    '  Ejemplo: git show main:data/contenido.json > /tmp/contenido.antes.json');
}

const vacio = function (s) { return !(s || '').trim(); };

async function leerFilas() {
  try {
    return await rest.leerTodas(URL_SB, CLAVE_SB, 'contenido?select=clave,es,de,en,tipo,seccion&order=clave');
  } catch (err) {
    if (err.status === 404 || (err.cuerpo || '').includes('42P01')) throw new Error('La tabla `contenido` no existe.');
    throw err;
  }
}

async function borrar(claves) {
  // clave=in.("a","b") con las comillas escapadas: las claves llevan puntos y guiones.
  const lista = claves.map(function (c) { return '"' + c.replace(/"/g, '\\"') + '"'; }).join(',');
  const res = await rest.pedir(URL_SB + '/rest/v1/contenido?clave=in.(' + encodeURIComponent(lista) + ')', {
    method: 'DELETE',
    headers: rest.cabeceras(CLAVE_SB, { Prefer: 'return=minimal' }),
    plazo: 20000
  });
  if (!res.ok) throw new Error('Supabase respondió ' + res.status + ' al borrar: ' + (await res.text()).slice(0, 300));
}

(async function () {
  const nuevo = JSON.parse(fs.readFileSync(RUTA_JSON, 'utf8'));
  const antes = JSON.parse(fs.readFileSync(RUTA_ANTES, 'utf8'));
  const filas = await leerFilas();
  const enBase = {};
  filas.forEach(function (f) { enBase[f.clave] = f; });

  const subir = [];                // filas completas a escribir (upsert)
  const resumen = { crear: 0, esActualizado: 0, esConservado: [], deRelleno: 0, enRelleno: 0, deActualizado: 0, enActualizado: 0, tipoSeccion: 0 };

  Object.keys(nuevo).forEach(function (clave) {
    const n = nuevo[clave];
    const f = enBase[clave];
    if (!f) {
      subir.push({ clave: clave, es: n.es || '', de: n.de || '', en: n.en || '', tipo: n.tipo || 'texto', seccion: n.seccion || '' });
      resumen.crear++;
      return;
    }
    const fila = { clave: clave, es: f.es || '', de: f.de || '', en: f.en || '', tipo: n.tipo || 'texto', seccion: n.seccion || '' };
    let cambia = false;

    if (fila.es !== n.es) {
      const defabrica = antes[clave] ? antes[clave].es : null;
      if (vacio(fila.es) || (defabrica !== null && fila.es === defabrica)) {
        fila.es = n.es; resumen.esActualizado++; cambia = true;
      } else {
        resumen.esConservado.push(clave);
      }
    }
    // Alemán e inglés: vacío -> se rellena; igual al de fábrica anterior y el repo lo
    // cambió -> se actualiza; cualquier otro caso es de Ricky y se respeta.
    [['de', 'deRelleno', 'deActualizado'], ['en', 'enRelleno', 'enActualizado']].forEach(function (c) {
      const idioma = c[0];
      if (vacio(n[idioma])) return;
      if (vacio(fila[idioma])) { fila[idioma] = n[idioma]; resumen[c[1]]++; cambia = true; return; }
      const defabrica = antes[clave] ? antes[clave][idioma] : null;
      if (fila[idioma] !== n[idioma] && defabrica && fila[idioma] === defabrica) {
        fila[idioma] = n[idioma]; resumen[c[2]]++; cambia = true;
      }
    });
    if ((f.tipo || 'texto') !== fila.tipo || (f.seccion || '') !== fila.seccion) { resumen.tipoSeccion++; cambia = true; }
    if (cambia) subir.push(fila);
  });

  // Claves que existían y ya no: se borran solo si siguen "de fábrica".
  const borrables = [];
  const huerfanasEditadas = [];
  Object.keys(antes).forEach(function (clave) {
    if (nuevo[clave]) return;
    const f = enBase[clave];
    if (!f) return;
    const intacta = f.es === antes[clave].es && vacio(f.de) && vacio(f.en);
    (intacta ? borrables : huerfanasEditadas).push(clave);
  });
  // Filas de la base que no están ni en el repo viejo ni en el nuevo: solo se avisa.
  const desconocidas = Object.keys(enBase).filter(function (c) { return !nuevo[c] && !antes[c]; });

  console.log('claves en el repo: ' + Object.keys(nuevo).length + ' · filas en la base: ' + filas.length);
  console.log('  crear filas nuevas ........................ ' + resumen.crear);
  console.log('  español de fábrica -> se actualiza ........ ' + resumen.esActualizado);
  console.log('  español editado por Ricky -> se conserva .. ' + resumen.esConservado.length);
  console.log('  alemán rellenado .......................... ' + resumen.deRelleno);
  console.log('  inglés rellenado .......................... ' + resumen.enRelleno);
  console.log('  alemán de fábrica -> se actualiza ......... ' + resumen.deActualizado);
  console.log('  inglés de fábrica -> se actualiza ......... ' + resumen.enActualizado);
  console.log('  tipo/sección corregidos ................... ' + resumen.tipoSeccion);
  console.log('  filas que ya no se usan y se borran ....... ' + borrables.length);
  if (resumen.esConservado.length) {
    console.log('\nTextos que Ricky editó y el repo cambió (se dejó el de Ricky; revisar a mano si hace falta):');
    resumen.esConservado.forEach(function (c) { console.log('  · ' + c); });
  }
  if (huerfanasEditadas.length) {
    console.log('\nClaves ya sin uso pero con ediciones de Ricky (NO se borran):');
    huerfanasEditadas.forEach(function (c) { console.log('  · ' + c); });
  }
  if (desconocidas.length) {
    console.log('\nFilas en la base que no están en ninguna versión del repo (NO se tocan):');
    desconocidas.forEach(function (c) { console.log('  · ' + c); });
  }

  if (!APLICAR) { console.log('\n[SIMULACION] no se escribió nada. Añade --aplicar para aplicar.'); return; }

  for (let i = 0; i < subir.length; i += LOTE) {
    await rest.subirFilas(URL_SB, CLAVE_SB, 'contenido', 'clave', subir.slice(i, i + LOTE));
    console.log('  escritas ' + Math.min(i + LOTE, subir.length) + '/' + subir.length);
  }
  for (let i = 0; i < borrables.length; i += LOTE) {
    await borrar(borrables.slice(i, i + LOTE));
    console.log('  borradas ' + Math.min(i + LOTE, borrables.length) + '/' + borrables.length);
  }
  console.log('Listo.');
})().catch(function (err) {
  console.error('Error: ' + err.message);
  process.exit(1);
});
