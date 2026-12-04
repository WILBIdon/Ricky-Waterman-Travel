/* Comprueba la lógica del traductor (lib/traducir.js) sin red ni claves:

     node scripts/probar-traduccion.js

   Usa un traductor falso inyectado. Cubre: las comprobaciones (etiquetas,
   números, enlaces, largo), el reintento, el descarte, copiar lo que no tiene
   letras, y los mensajes de error. El recorrido completo con el panel, el SDK
   y Supabase se prueba aparte, contra servidores falsos. Termina con 1 si falla. */
'use strict';
const t = require('../lib/traducir');
let bien = 0, mal = 0;
function ok(nombre, cond, detalle) {
  if (cond) { bien++; return; }
  mal++; console.log('  ✗ ' + nombre + (detalle !== undefined ? '  → ' + JSON.stringify(detalle) : ''));
}

(async () => {
  // ---- validar ----
  const v = t.validar;
  ok('texto igual con formato: vale', v('Tour de 15 días · <strong>US$4.390</strong>', '15-Tage-Tour · <strong>US$ 4.390</strong>', true) === '');
  ok('separador de miles distinto (4.390 / 4,390): vale', v('Cuesta US$4.390', 'It costs US$4,390', false) === '');
  ok('falta una etiqueta: no vale', v('Hola <strong>mundo</strong>', 'Hallo Welt', true) !== '');
  ok('etiquetas en otro orden: no vale', v('<b>a</b><i>b</i>', '<i>b</i><b>a</b>', true) !== '');
  ok('<br /> y <br> son lo mismo', v('Uno<br>dos tres cuatro', 'Eins<br />zwei drei vier', true) === '');
  ok('cambia el color del span: no vale', v('<span style="color:#fff">Hola amigo</span>', '<span style="color:#000">Hallo Freund</span>', true) !== '');
  ok('<script> añadido a un texto plano: no vale', v('Hola amigo mío', 'Hallo<script>x</script>', false) !== '');
  ok('precio distinto: no vale', v('Cuesta 4390 dólares por persona', 'Es kostet 4930 Dollar pro Person', false) !== '');
  ok('"2" como "zwei": vale', v('Dos noches en 2 posadas', 'Zwei Nächte in zwei Posadas', false) === '' || v('Duerme 2 noches', 'Schlafe zwei Nächte', false) === '');
  ok('"2" como "drei": no vale', v('Duerme 2 noches', 'Schlafe drei Nächte', false) !== '');
  ok('teléfono distinto: no vale', v('Llámanos al +43 677 6421 6757', 'Ruf uns an: +43 677 6421 6758', false) !== '');
  ok('email distinto: no vale', v('Escribe a hola@ejemplo.com ya', 'Schreib an hallo@ejemplo.com jetzt', false) !== '');
  ok('URL en el texto conservada: vale', v('Mira https://wa.me/123 ahora', 'Sieh https://wa.me/123 jetzt', false) === '');
  ok('vacío: no vale', v('Hola mundo', '   ', false) !== '');
  ok('largo absurdo (muy corto): no vale', v('Una frase bastante larga para comprobar el largo', 'Ja', false) !== '');
  ok('largo absurdo (muy largo): no vale', v('Una frase bastante larga para comprobar', 'x'.repeat(400), false) !== '');
  ok('entidades (&amp;): vale', v('Sol &amp; playa para todos', 'Sonne &amp; Strand für alle', false) === '');

  // ---- sinLetras ----
  ok('teléfono: sin letras', t.sinLetras('+43 677 6421 6757'));
  ok('precio con US: tiene letras', !t.sinLetras('US$4.390'));
  ok('solo etiquetas y números: sin letras', t.sinLetras('<strong>15</strong> — 20'));

  // ---- traducir con un proveedor falso ----
  let llamadas = [];
  function falso(cuando) {
    llamadas = [];
    t.usarProveedor(async (p) => { llamadas.push(p); return cuando(p, llamadas.length); });
  }
  const buenos = (p) => { const s = {}; p.destinos.forEach((d) => { s[d] = '[' + d + '] ' + p.texto; }); return s; };

  falso(buenos);
  let r = await t.traducir({ origen: 'es', texto: 'Hola, viajero valiente', destinos: ['es', 'de', 'en'], html: false });
  ok('no se traduce al propio idioma', Object.keys(r.valores).sort().join() === 'de,en' && llamadas[0].destinos.join() === 'de,en', { v: r.valores, d: llamadas[0] && llamadas[0].destinos });
  ok('devuelve los textos', r.valores.de === '[de] Hola, viajero valiente' && Object.keys(r.fallos).length === 0);

  falso(buenos);
  r = await t.traducir({ origen: 'es', texto: '+43 677 6421 6757', destinos: ['de', 'en'], html: false });
  ok('lo que no tiene letras se copia y no llama al traductor', llamadas.length === 0 && r.valores.de === '+43 677 6421 6757' && r.valores.en === '+43 677 6421 6757');

  falso((p, n) => n === 1 ? { de: 'Hallo Welt', en: '[en] ' + p.texto } : { de: '[de] ' + p.texto });
  r = await t.traducir({ origen: 'es', texto: 'Hola <strong>mundo</strong> entero', destinos: ['de', 'en'], html: true });
  ok('reintento: solo el idioma que falló, con el motivo', llamadas.length === 2 && llamadas[1].destinos.join() === 'de' && /formato/.test(llamadas[1].errores.de), llamadas.map((x) => x.errores));
  ok('tras el reintento, los dos valen', r.valores.de && r.valores.en && Object.keys(r.fallos).length === 0, r);

  falso((p) => ({ de: 'siempre mal', en: '[en] ' + p.texto }));
  r = await t.traducir({ origen: 'es', texto: 'Hola <strong>mundo</strong> entero', destinos: ['de', 'en'], html: true });
  ok('si sigue mal tras 2 intentos: ese idioma va a fallos, el otro vale', llamadas.length === 2 && r.fallos.de && !r.valores.de && r.valores.en, r);

  falso(() => ({ de: 'Hallo' }));
  r = await t.traducir({ origen: 'es', texto: 'Hola mundo entero, hoy', destinos: ['de', 'en'], html: false });
  ok('si la respuesta no trae un idioma, se informa', r.fallos.en && /no incluy/.test(r.fallos.en), r);

  falso(() => { const e = new Error('x'); e.status = 429; throw e; });
  let err = null;
  try { await t.traducir({ origen: 'es', texto: 'Hola mundo', destinos: ['de'], html: false }); } catch (e) { err = e; }
  ok('el traductor se cae: error con motivo en español', err && /saturado/.test(err.motivo), err && err.motivo);
  falso(() => { const e = new Error('Your credit balance is too low'); e.status = 400; throw e; });
  err = null;
  try { await t.traducir({ origen: 'es', texto: 'Hola mundo', destinos: ['de'], html: false }); } catch (e) { err = e; }
  ok('sin saldo: lo dice', err && /saldo/.test(err.motivo), err && err.motivo);

  t.usarProveedor(null);
  const claveAntes = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  ok('sin clave: no disponible, con motivo', !t.disponible() && /ANTHROPIC_API_KEY/.test(t.motivoNoDisponible()));
  err = null;
  try { await t.traducir({ origen: 'es', texto: 'Hola mundo', destinos: ['de'], html: false }); } catch (e) { err = e; }
  ok('sin clave: traducir lanza "sin-clave"', err && err.codigo === 'sin-clave' && /ANTHROPIC_API_KEY/.test(err.motivo));
  r = await t.traducir({ origen: 'es', texto: '+43 677', destinos: ['de'], html: false });
  ok('sin clave: aun así copia lo que no tiene letras', r.valores.de === '+43 677');
  if (claveAntes !== undefined) process.env.ANTHROPIC_API_KEY = claveAntes;

  ok('mensajes: 401', /clave/.test(t.describirError({ status: 401 })));
  ok('mensajes: 500', /no responde/.test(t.describirError({ status: 503 })));
  ok('mensajes: red', /conexi/.test(t.describirError(Object.assign(new Error('fetch failed'), {}))));
  ok('mensajes: rechazo', /se neg/.test(t.describirError({ codigo: 'rechazado' })));

  console.log('Traductor: ' + bien + ' bien, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
