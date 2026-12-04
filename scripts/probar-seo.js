/* Comprueba el SEO y la preparación para asistentes de IA, sin servidor ni
   Supabase (lee data/contenido.json):

     node scripts/probar-seo.js

   Por página indexable e idioma:
     - Un solo <h1>; título y descripción con longitud razonable.
     - Datos estructurados (JSON-LD): se leen bien, están los nodos esperados,
       ninguna referencia @id apunta a la nada.
     - Las preguntas frecuentes de los datos estructurados son EXACTAMENTE las
       que se ven en la página (Google lo exige) y los precios de las ofertas
       coinciden con los que se ven.
     - Ninguna llamada a terceros (Google Fonts, Font Awesome): ni en el HTML ni en el CSS.
     - Toda foto lleva descripción (alt); la imagen al compartir existe y mide 1200×630.
     - La página que no se indexa (tienda) no lleva datos estructurados.
   Y, de forma global: llms.txt y llms-full.txt citan todas las páginas en los tres
   idiomas y todas las preguntas frecuentes; robots.txt nombra a los rastreadores de IA.
   Termina con código 1 si algo falla. */
'use strict';
const fs = require('fs');
const path = require('path');
const { render, claves, paginas } = require('../render');
const idiomas = require('../lib/idiomas');
const seo = require('../lib/seo');

const RAIZ = path.join(__dirname, '..');
const ORIGEN = 'https://ejemplo.test';
let bien = 0, mal = 0;
const fallos = [];
function comprobar(nombre, ok, detalle) {
  if (ok) { bien++; return; }
  mal++; fallos.push(nombre + (detalle ? '  → ' + detalle : ''));
}
function plano(h) { return String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim(); }

function jsonLdDe(html) {
  const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  if (!m) return null;
  return JSON.parse(m[1]);
}

const css = fs.readFileSync(path.join(RAIZ, 'assets', 'css', 'styles.css'), 'utf8') + fs.readFileSync(path.join(RAIZ, 'assets', 'css', 'iconos.css'), 'utf8');
comprobar('CSS: sin llamadas a Google Fonts', !/fonts\.(googleapis|gstatic)\.com/.test(css));
['inter-latin', 'unbounded-latin'].forEach(function (f) {
  comprobar('fuente propia existe: ' + f, fs.existsSync(path.join(RAIZ, 'assets', 'fonts', f + '.woff2')));
});

claves.forEach(function (clave) {
  const cfg = paginas[clave];
  const indexable = !/noindex/i.test(cfg.robots || '');
  idiomas.IDIOMAS.forEach(function (lang) {
    const id = clave + ' [' + lang + ']';
    const html = render(clave, lang, { origen: ORIGEN });

    comprobar(id + ': un solo <h1>', (html.match(/<h1[\s>]/g) || []).length === 1, String((html.match(/<h1[\s>]/g) || []).length));
    const titulo = plano((/<title>([\s\S]*?)<\/title>/.exec(html) || [])[1] || '');
    const desc = (/<meta name="description" content="([^"]*)"/.exec(html) || [])[1] || '';
    comprobar(id + ': título entre 15 y 75 caracteres', titulo.length >= 15 && titulo.length <= 75, titulo.length + ': ' + titulo);
    comprobar(id + ': descripción entre 50 y 170 caracteres', desc.length >= 50 && desc.length <= 170, desc.length + ': ' + desc);
    comprobar(id + ': sin llamadas a terceros de fuentes o iconos', !/fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com/.test(html));
    comprobar(id + ': todas las fotos con alt', (html.match(/<img\b(?![^>]*\balt=")[^>]*>/g) || []).length === 0, (html.match(/<img\b(?![^>]*\balt=")[^>]*>/g) || [])[0]);

    const og = (/<meta property="og:image" content="([^"]*)"/.exec(html) || [])[1] || '';
    const ogLocal = og.replace(ORIGEN + '/', '');
    comprobar(id + ': imagen al compartir existe', fs.existsSync(path.join(RAIZ, ogLocal)), og);
    if (/assets\/og\//.test(og)) {
      comprobar(id + ': imagen al compartir de 1200×630', html.indexOf('og:image:width" content="1200"') !== -1 && html.indexOf('og:image:height" content="630"') !== -1);
    }

    const ld = jsonLdDe(html);
    if (!indexable) { comprobar(id + ': página no indexable sin datos estructurados', ld === null); return; }
    comprobar(id + ': tiene datos estructurados', ld !== null);
    if (!ld) return;
    const nodos = ld['@graph'];
    const tipos = nodos.map(function (n) { return n['@type']; });
    ['TravelAgency', 'WebSite'].forEach(function (t) { comprobar(id + ': nodo ' + t, tipos.indexOf(t) !== -1); });
    comprobar(id + ': nodo de página', tipos.some(function (t) { return /^(WebPage|ProfilePage|AboutPage)$/.test(t); }));
    if (clave !== 'index') comprobar(id + ': migas de pan', tipos.indexOf('BreadcrumbList') !== -1);
    const definidos = new Set();
    nodos.forEach(function (n) { if (n['@id']) definidos.add(n['@id']); });
    (function recorre(x) {
      if (Array.isArray(x)) return x.forEach(recorre);
      if (x && typeof x === 'object') {
        const k = Object.keys(x);
        if (k.length === 1 && k[0] === '@id') comprobar(id + ': @id definido ' + x['@id'], definidos.has(x['@id']));
        k.forEach(function (c) { recorre(x[c]); });
      }
    })(nodos);
    // URLs completas y del idioma de la página
    comprobar(id + ': url de la página en su idioma', JSON.stringify(ld).indexOf(ORIGEN + idiomas.ruta(clave, lang)) !== -1);
    comprobar(id + ': inLanguage', nodos.some(function (n) { return n.inLanguage === lang; }));

    // Preguntas frecuentes: las mismas que se ven.
    const faq = nodos.filter(function (n) { return n['@type'] === 'FAQPage'; })[0];
    const visibles = (html.match(/<summary>[\s\S]*?<\/summary>\s*<p>[\s\S]*?<\/p>/g) || []).filter(function (b) { return true; });
    const preguntasVisibles = [];
    html.replace(/<details class="faq-item">\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g, function (_, q, a) { preguntasVisibles.push([plano(q), plano(a)]); return ''; });
    if (seo.preguntas(require('../lib/contenido').textos(lang), clave).length) {
      comprobar(id + ': hay FAQPage', Boolean(faq));
      comprobar(id + ': preguntas visibles = preguntas estructuradas', faq && faq.mainEntity.length === preguntasVisibles.length, (faq ? faq.mainEntity.length : 0) + ' vs ' + preguntasVisibles.length);
      if (faq) faq.mainEntity.forEach(function (p, i) {
        comprobar(id + ': pregunta ' + (i + 1) + ' idéntica', preguntasVisibles[i] && plano(p.name) === preguntasVisibles[i][0]);
        comprobar(id + ': respuesta ' + (i + 1) + ' idéntica', preguntasVisibles[i] && plano(p.acceptedAnswer.text) === preguntasVisibles[i][1]);
      });
    } else {
      comprobar(id + ': sin FAQPage si no hay preguntas visibles', !faq);
    }

    // Precios de las ofertas: coinciden con los que se ven en la página.
    const textoPagina = plano(html.slice(html.indexOf('<body')).replace(/<script[\s\S]*?<\/script>/g, ' '));
    nodos.filter(function (n) { return n.offers; }).forEach(function (n) {
      const precio = n.offers.price;
      const formatos = [precio.toLocaleString('en-US'), precio.toLocaleString('de-DE'), String(precio)];
      comprobar(id + ': precio ' + precio + ' visible en la página (' + n.name.slice(0, 30) + ')', formatos.some(function (f) { return textoPagina.indexOf(f) !== -1; }));
      comprobar(id + ': oferta en dólares', n.offers.priceCurrency === 'USD');
    });
  });
});

// Global: llms.txt, llms-full.txt, robots.txt
const llms = seo.llmsTxt(ORIGEN, paginas);
const full = seo.llmsFull(ORIGEN, paginas);
claves.filter(function (c) { return !/noindex/i.test(paginas[c].robots || ''); }).forEach(function (c) {
  idiomas.IDIOMAS.forEach(function (l) {
    comprobar('llms.txt cita ' + c + ' [' + l + ']', llms.indexOf(ORIGEN + idiomas.ruta(c, l)) !== -1);
    comprobar('llms-full.txt cita ' + c + ' [' + l + ']', full.indexOf(ORIGEN + idiomas.ruta(c, l)) !== -1);
  });
});
comprobar('llms.txt empieza con "# "', /^# Waterman Experience Tour/.test(llms));
comprobar('llms.txt sin [[clave]]', llms.indexOf('[[') === -1 && full.indexOf('[[') === -1);
['destinos', 'index', 'destino-roques'].forEach(function (c) {
  idiomas.IDIOMAS.forEach(function (l) {
    seo.preguntas(require('../lib/contenido').textos(l), c).forEach(function (p) {
      comprobar('llms-full.txt incluye la pregunta de ' + c + ' [' + l + ']: ' + p.q.slice(0, 30), full.indexOf(p.q) !== -1);
    });
  });
});
const robots = fs.readFileSync(path.join(RAIZ, 'robots.txt'), 'utf8');
['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'Googlebot', 'Bingbot'].forEach(function (b) {
  comprobar('robots.txt permite a ' + b, new RegExp('User-agent: ' + b + '\\s+Allow: /').test(robots));
});
comprobar('robots.txt no bloquea la web entera', !/Disallow:\s*\/\s*$/m.test(robots));

console.log('SEO: ' + bien + ' bien, ' + mal + ' mal');
if (fallos.length) { console.log('\nFALLOS:'); fallos.slice(0, 40).forEach(function (f) { console.log('  ✗ ' + f); }); if (fallos.length > 40) console.log('  … y ' + (fallos.length - 40) + ' más'); }
process.exit(mal ? 1 : 0);
