/* Comprueba que cada página sale bien en los tres idiomas, sin servidor ni
   Supabase (lee data/contenido.json):

     node scripts/probar-idiomas.js

   Qué mira, página por página e idioma por idioma:
     - <html lang>, canonical y los cuatro hreflang (es, de, en, x-default).
     - Ningún texto sin resolver ("[[clave]]").
     - En alemán e inglés: ningún enlace ni recurso relativo (se rompería bajo /de/),
       todos los recursos /assets/... existen en disco, y los enlaces internos
       llevan a páginas que existen y se quedan en el mismo idioma.
     - Los mensajes de WhatsApp van en el idioma de la página.
     - Aviso (no fallo): textos visibles idénticos al español en alemán/inglés,
       por si quedó algo sin traducir.
   Termina con código 1 si algo falla. */
'use strict';
const fs = require('fs');
const path = require('path');
const { render, claves } = require('../render');
const idiomas = require('../lib/idiomas');
const contenido = require('../lib/contenido');

const RAIZ = path.join(__dirname, '..');
const ORIGEN = 'https://ejemplo.test';
let bien = 0, mal = 0;
const fallos = [];
function comprobar(nombre, ok, detalle) {
  if (ok) { bien++; return; }
  mal++; fallos.push(nombre + (detalle ? '  → ' + detalle : ''));
}

function atributosUrl(html) {
  const res = [];
  const re = /\s(href|src|poster|data-src|data-src-movil|data-hover)="([^"]*)"/g;
  let m;
  while ((m = re.exec(html))) res.push({ attr: m[1], valor: m[2] });
  const css = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
  while ((m = css.exec(html))) res.push({ attr: 'url()', valor: m[1] });
  return res;
}

/* Textos visibles, sin scripts, estilos ni etiquetas. */
function textosVisibles(html) {
  const cuerpo = html.slice(html.indexOf('<body'))
    .replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ');
  return cuerpo.split(/<[^>]+>/).map(function (t) {
    return t.replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
  }).filter(function (t) { return t.length > 0; });
}

const generado = {};
claves.forEach(function (clave) {
  idiomas.IDIOMAS.forEach(function (lang) {
    generado[clave + '|' + lang] = render(clave, lang, { origen: ORIGEN });
  });
});

claves.forEach(function (clave) {
  idiomas.IDIOMAS.forEach(function (lang) {
    const html = generado[clave + '|' + lang];
    const id = clave + ' [' + lang + ']';
    comprobar(id + ': <html lang>', html.indexOf('<html lang="' + lang + '">') !== -1);
    comprobar(id + ': canonical a sí misma', html.indexOf('<link rel="canonical" href="' + ORIGEN + idiomas.ruta(clave, lang) + '">') !== -1);
    ['es', 'de', 'en'].forEach(function (otro) {
      comprobar(id + ': hreflang ' + otro, html.indexOf('hreflang="' + otro + '" href="' + ORIGEN + idiomas.ruta(clave, otro) + '"') !== -1);
    });
    comprobar(id + ': hreflang x-default', html.indexOf('hreflang="x-default" href="' + ORIGEN + idiomas.ruta(clave, idiomas.IDIOMA_X_DEFAULT) + '"') !== -1);
    comprobar(id + ': sin [[clave]] sin resolver', html.indexOf('[[') === -1);
    comprobar(id + ': og:image completa', /<meta property="og:image" content="https:\/\/ejemplo\.test\/assets\//.test(html), (/og:image" content="([^"]*)"/.exec(html) || [])[1]);
    // Selector con banderas en los tres sitios (menú, menú móvil y pie): 3 enlaces, solo uno
    // marcado como actual (el idioma de la página), cada uno con su nombre accesible y su
    // bandera dibujada, y sin el nombre del idioma escrito como texto visible.
    ['banderas-nav', 'mobile-lang', 'footer-lang'].forEach(function (zona) {
      const bloque = new RegExp('class="banderas ' + zona + '"[^>]*>([\\s\\S]*?)</div>').exec(html);
      const enlaces = bloque ? (bloque[1].match(/<a [^>]*>[\s\S]*?<\/a>/g) || []) : [];
      const actuales = enlaces.filter(function (a) { return /aria-current="true"/.test(a); });
      comprobar(id + ': banderas ' + zona + ' (3 enlaces)', enlaces.length === 3);
      comprobar(id + ': banderas ' + zona + ' (1 actual = idioma de la página)', actuales.length === 1 && actuales[0].indexOf('hreflang="' + lang + '"') !== -1);
      comprobar(id + ': banderas ' + zona + ' (nombre accesible y bandera, sin texto)', enlaces.length === 3 && enlaces.every(function (a) {
        return /aria-label="(Español|Deutsch|English)"/.test(a) && /<svg class="bandera"/.test(a) && !/>\s*(Español|Deutsch|English)\s*<\/a>/.test(a);
      }));
    });
    comprobar(id + ': sprite con las 3 banderas', ['es', 'de', 'en'].every(function (c) { return html.indexOf('<symbol id="bandera-' + c + '"') !== -1; }));

    const urls = atributosUrl(html);
    urls.forEach(function (u) {
      const v = u.valor;
      const externa = /^(https?:|mailto:|tel:|data:|javascript:)/i.test(v);
      if (externa || v === '' || v.charAt(0) === '#') return;
      if (lang !== idiomas.IDIOMA_RAIZ) {
        comprobar(id + ': ' + u.attr + ' no relativo', v.charAt(0) === '/', v);
      }
      if (v.indexOf('/assets/') === 0) {
        const ruta = path.join(RAIZ, v.split('?')[0].split('#')[0]);
        comprobar(id + ': recurso existe ' + v, fs.existsSync(ruta));
      }
    });

    if (lang !== idiomas.IDIOMA_RAIZ) {
      // Enlaces entre páginas: existen y se quedan en el idioma (menos el selector).
      const re = /<a ([^>]*)>/g;
      let m;
      while ((m = re.exec(html))) {
        const h = /href="([^"]*)"/.exec(m[1]);
        if (!h || /data-idioma=/.test(m[1])) continue;
        const v = h[1].split('#')[0];
        if (/^(https?:|mailto:|tel:)/.test(v) || v === '') continue;
        comprobar(id + ': enlace en el mismo idioma ' + h[1], v.indexOf('/' + lang + '/') === 0, h[1]);
        const nombre = v === '/' + lang + '/' ? 'index' : v.replace('/' + lang + '/', '').replace(/\.html$/, '');
        comprobar(id + ': enlace a página que existe ' + h[1], claves.indexOf(nombre) !== -1, nombre);
      }
      // WhatsApp: el mensaje no es el del español.
      const esHtml = generado[clave + '|es'];
      const msgs = function (h) { return (h.match(/wa\.me\/[^"]*\?text=([^"]*)"/g) || []); };
      const mios = msgs(html), esp = msgs(esHtml);
      mios.forEach(function (x) { comprobar(id + ': WhatsApp traducido', esp.indexOf(x) === -1, decodeURIComponent((/text=(.*)"/.exec(x) || [])[1] || '').slice(0, 60)); });
    }
  });
});

// Aviso: textos que salen igual que en español (puede ser un nombre propio; revisar).
const avisos = [];
claves.forEach(function (clave) {
  const es = new Set(textosVisibles(generado[clave + '|es']));
  ['de', 'en'].forEach(function (lang) {
    textosVisibles(generado[clave + '|' + lang]).forEach(function (t) {
      if (t.length >= 25 && es.has(t) && /[a-záéíóúñ]{4}/i.test(t)) avisos.push(clave + ' [' + lang + ']: ' + t.slice(0, 90));
    });
  });
});

// Todas las claves traducidas: nada vacío en alemán ni inglés.
const todo = contenido.todo();
const vacias = Object.keys(todo).filter(function (k) { return !(todo[k].de || '').trim() || !(todo[k].en || '').trim(); });
comprobar('contenido.json: todas las claves tienen alemán e inglés', vacias.length === 0, vacias.slice(0, 5).join(', '));

console.log('Comprobaciones: ' + bien + ' bien, ' + mal + ' mal  (' + claves.length + ' páginas × ' + idiomas.IDIOMAS.length + ' idiomas)');
if (fallos.length) { console.log('\nFALLOS:'); fallos.slice(0, 40).forEach(function (f) { console.log('  ✗ ' + f); }); if (fallos.length > 40) console.log('  … y ' + (fallos.length - 40) + ' más'); }
if (avisos.length) { console.log('\nAvisos (textos iguales al español; revisar si son nombres propios):'); avisos.slice(0, 30).forEach(function (a) { console.log('  · ' + a); }); }
process.exit(mal ? 1 : 0);
