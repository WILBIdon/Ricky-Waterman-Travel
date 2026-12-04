/* SEO y GEO (cómo entienden la web los buscadores y los asistentes de IA).

   Aquí vive todo lo que se genera "a máquina" para ellos:
     - los datos estructurados (Schema.org, JSON-LD) de cada página e idioma;
     - llms.txt y llms-full.txt (resumen de la web pensado para modelos de lenguaje);
     - la fecha de última modificación del sitemap.

   Regla de oro: NADA de lo que sale aquí se escribe a mano ni se inventa. Los
   nombres, precios, itinerarios y preguntas frecuentes se leen de la misma
   base de textos que pinta la página (lib/contenido.js). Si Ricky cambia un
   precio en el panel, la página, los datos estructurados y llms.txt cambian a
   la vez; lo que ve el visitante y lo que lee Google no pueden contradecirse.
   Lo que la web no dice (visados, seguridad, fechas…) tampoco se afirma aquí. */
'use strict';
const fs = require('fs');
const path = require('path');
const contenido = require('./contenido');
const idiomas = require('./idiomas');

const RAIZ = path.join(__dirname, '..');
const NOMBRE = 'Waterman Experience Tour';
const TELEFONO = '+4367764216757';
const WHATSAPP = '4367764216757';
const REDES = ['https://instagram.com/rickywaterman', 'https://facebook.com/rickywaterman', 'https://youtube.com/@rickywaterman'];
// Zona a la que se dirige la web (decisión del dueño: público de Europa, en alemán e inglés).
const ZONA = [['AT', 'Österreich'], ['DE', 'Deutschland'], ['CH', 'Schweiz']];
const IMAGEN_DEFECTO = 'assets/og/index.jpg';

/* ------------------------------ utilidades ------------------------------ */
function existe(clave) {
  const e = contenido.todo()[clave];
  return Boolean(e && ((e.es || '').trim()));
}
// Texto de una clave sin etiquetas HTML ni espacios de más. '' si la clave no existe.
function texto(t, clave) {
  if (!existe(clave)) return '';
  return String(t(clave) || '')
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
    .replace(/&euro;/g, '€').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&rarr;/g, '→').replace(/&#8211;/g, '–')
    .replace(/\s+/g, ' ').trim();
}
// "US$ 4.390" / "US$4,390" / "Desde US$2.800" → 4390 / 4390 / 2800. null si no hay número.
function numero(s) {
  const m = /(\d[\d.,]*)/.exec(s || '');
  if (!m) return null;
  const n = parseInt(m[1].replace(/[.,]/g, ''), 10);
  return isNaN(n) ? null : n;
}
function sinMarca(titulo) { return String(titulo || '').replace(/\s*[|—–-]\s*Waterman Experience Tour\s*$/i, '').trim(); }
function absoluta(origen, ruta) {
  if (!ruta) return '';
  return /^https?:/i.test(ruta) ? ruta : origen + '/' + String(ruta).replace(/^\/+/, '');
}

/* Cuántas filas tiene un bloque (datos clave o preguntas frecuentes) en una página:
   cuenta claves seguidas: pregunta, pregunta-2, pregunta-3… */
function contar(pagina, bloque, campo) {
  let n = 0;
  for (let i = 1; i < 60; i++) {
    if (existe(pagina + '.' + bloque + '.' + campo + (i === 1 ? '' : '-' + i))) n = i; else break;
  }
  return n;
}
function contarBloques(pagina) {
  return { n_datos: contar(pagina, 'datos', 'dato'), n_faq: contar(pagina, 'faq', 'pregunta') };
}
function preguntas(t, pagina) {
  const n = contar(pagina, 'faq', 'pregunta');
  const res = [];
  for (let i = 1; i <= n; i++) {
    const suf = i === 1 ? '' : '-' + i;
    res.push({ q: texto(t, pagina + '.faq.pregunta' + suf), a: texto(t, pagina + '.faq.respuesta' + suf) });
  }
  return res;
}
function datos(t, pagina) {
  const n = contar(pagina, 'datos', 'dato');
  const res = [];
  for (let i = 1; i <= n; i++) {
    const suf = i === 1 ? '' : '-' + i;
    res.push({ k: texto(t, pagina + '.datos.dato' + suf), v: texto(t, pagina + '.datos.valor' + suf) });
  }
  return res;
}

/* ------------------------- los viajes, desde los textos ------------------------- */
// Viajes con precio visible en la página "Tours y Destinos".
const VIAJES_SUELTOS = [
  { pagina: 'destino-choroni', nombre: 'comun.footer.a', precio: 'destinos.choroni.precio', nota: 'destinos.choroni.precio-nota' },
  { pagina: 'destino-margarita', nombre: 'comun.footer.a-2', precio: 'destinos.islas.precio-margarita', nota: 'destinos.islas.precio-nota' },
  { pagina: 'destino-coche', nombre: 'comun.footer.a-3', precio: 'destinos.islas.precio-coche', nota: 'destinos.islas.precio-nota' },
  { pagina: 'destino-roques', nombre: 'comun.footer.a-4', precio: 'destinos.roques.precio', nota: 'destinos.roques.precio-nota' }
];

function oferta(t, base, urlOferta, claveEuros, claveNota, precio, idAgencia) {
  if (!precio) return undefined;
  const nota = [texto(t, claveEuros), texto(t, claveNota)].filter(Boolean).join(' · ');
  const o = { '@type': 'Offer', url: urlOferta, price: precio, priceCurrency: 'USD', seller: { '@id': idAgencia } };
  if (nota) o.description = nota;
  return o;
}

function tour15(t, lang, base, idAgencia, imagen) {
  const pagina = base + idiomas.ruta('destinos', lang);
  const trip = {
    '@type': 'TouristTrip',
    '@id': pagina + '#tour-15-dias',
    name: texto(t, 'destinos.tour.h2'),
    description: [texto(t, 'destinos.tour.p'), texto(t, 'destinos.tour.p-2')].filter(Boolean).join(' '),
    url: pagina + '#tour',
    image: imagen,
    inLanguage: lang,
    provider: { '@id': idAgencia }
  };
  const paradas = [['destinos.itinerario.h3', 'destinos.itinerario.tema'], ['destinos.itinerario.h3-2', 'destinos.itinerario.tema-2'], ['destinos.itinerario.h3-3', 'destinos.itinerario.tema-3']]
    .filter(function (p) { return existe(p[0]); });
  if (paradas.length) {
    trip.itinerary = {
      '@type': 'ItemList',
      itemListElement: paradas.map(function (p, i) {
        const lugar = { '@type': 'Place', name: texto(t, p[0]) };
        const d = texto(t, p[1]); if (d) lugar.description = d;
        return { '@type': 'ListItem', position: i + 1, item: lugar };
      })
    };
  }
  const o = oferta(t, base, pagina + '#precio', 'destinos.precio.euros', 'destinos.precio.div-2', numero(texto(t, 'destinos.precio.div')), idAgencia);
  if (o) trip.offers = o;
  return trip;
}

function viajeSuelto(t, lang, base, idAgencia, v, imagen) {
  const url = base + idiomas.ruta(v.pagina, lang);
  const trip = {
    '@type': 'TouristTrip',
    '@id': url + '#viaje',
    name: texto(t, v.nombre),
    description: texto(t, v.pagina + '.meta.descripcion'),
    url: url,
    image: imagen,
    inLanguage: lang,
    provider: { '@id': idAgencia }
  };
  const o = oferta(t, base, url, '', v.nota, numero(texto(t, v.precio)), idAgencia);
  if (o) trip.offers = o;
  return trip;
}

function persona(t, base, id, nombre, claveRol, claveDescripcion, idAgencia, extra) {
  const p = Object.assign({ '@type': 'Person', '@id': id, name: nombre, worksFor: { '@id': idAgencia } }, extra || {});
  const rol = texto(t, claveRol); if (rol) p.jobTitle = rol;
  const d = texto(t, claveDescripcion); if (d) p.description = d;
  return p;
}

/* ------------------------------ el grafo ------------------------------ */
const NOMBRE_EN_MIGAS = {
  'ricky': 'comun.nav.a', 'destinos': 'comun.nav.a-2', 'tripulacion': 'comun.nav.a-5', 'tienda': 'comun.nav.a-6',
  'destino-caracas': 'comun.footer.a-9', 'destino-choroni': 'comun.footer.a', 'destino-margarita': 'comun.footer.a-2',
  'destino-coche': 'comun.footer.a-3', 'destino-roques': 'comun.footer.a-4', 'destino-canaima': 'comun.footer.a-5'
};

function grafo(clave, lang, origen, cfg) {
  const base = origen.replace(/\/+$/, '');
  const t = contenido.textos(lang);
  const url = base + idiomas.ruta(clave, lang);
  const idAgencia = base + '/#agencia';
  const idRicky = base + '/#ricky';
  const imagen = absoluta(base, (cfg && cfg.og_imagen) || IMAGEN_DEFECTO);
  const nodos = [];

  // Rango de precios real de lo que se vende (mínimo y máximo de los viajes publicados).
  const precios = [numero(texto(t, 'destinos.precio.div'))]
    .concat(VIAJES_SUELTOS.map(function (v) { return numero(texto(t, v.precio)); })).filter(Boolean);
  const agencia = {
    '@type': 'TravelAgency',
    '@id': idAgencia,
    name: NOMBRE,
    url: base + '/',
    logo: { '@type': 'ImageObject', url: base + '/assets/logo-full-services.png', width: 1772, height: 1772 },
    image: absoluta(base, IMAGEN_DEFECTO),
    description: texto(t, 'index.datos-estructurados.descripcion-ficha'),
    telephone: TELEFONO,
    address: { '@type': 'PostalAddress', addressLocality: 'Wien', addressCountry: 'AT' },
    areaServed: ZONA.map(function (z) { return { '@type': 'Country', name: z[1], identifier: z[0] }; }),
    founder: { '@type': 'Person', '@id': idRicky, name: 'Ricky Waterman', alternateName: 'Ricardo Parada' },
    sameAs: REDES
  };
  if (precios.length) agencia.priceRange = 'US$' + Math.min.apply(null, precios).toLocaleString('en-US') + '–US$' + Math.max.apply(null, precios).toLocaleString('en-US');
  nodos.push(agencia);

  nodos.push({
    '@type': 'WebSite', '@id': base + '/#sitio', url: base + '/', name: NOMBRE, inLanguage: lang,
    publisher: { '@id': idAgencia }
  });

  const tipoPagina = clave === 'ricky' ? 'ProfilePage' : clave === 'tripulacion' ? 'AboutPage' : 'WebPage';
  const pagina = {
    '@type': tipoPagina, '@id': url + '#pagina', url: url, inLanguage: lang,
    name: texto(t, clave + '.meta.titulo'), description: texto(t, clave + '.meta.descripcion'),
    isPartOf: { '@id': base + '/#sitio' },
    primaryImageOfPage: { '@type': 'ImageObject', url: imagen }
  };
  if (clave === 'index') pagina.about = { '@id': idAgencia };

  // Migas de pan: Inicio > (Tours y Destinos >) página
  if (clave !== 'index') {
    const items = [{ nombre: texto(t, 'comun.menu-movil.a'), url: base + idiomas.ruta('index', lang) }];
    if (/^destino-/.test(clave)) items.push({ nombre: texto(t, NOMBRE_EN_MIGAS.destinos), url: base + idiomas.ruta('destinos', lang) });
    items.push({ nombre: texto(t, NOMBRE_EN_MIGAS[clave] || '') || sinSufijo(texto(t, clave + '.meta.titulo')), url: url });
    nodos.push({
      '@type': 'BreadcrumbList', '@id': url + '#migas',
      itemListElement: items.map(function (it, i) { return { '@type': 'ListItem', position: i + 1, name: it.nombre, item: it.url }; })
    });
    pagina.breadcrumb = { '@id': url + '#migas' };
  }
  function sinSufijo(s) { return sinMarca(s); }

  // Lo propio de cada página.
  if (clave === 'index') {
    nodos.push(tour15(t, lang, base, idAgencia, absoluta(base, 'assets/og/destinos.jpg')));
  }
  if (clave === 'destinos') {
    nodos.push(tour15(t, lang, base, idAgencia, absoluta(base, 'assets/og/destinos.jpg')));
    VIAJES_SUELTOS.forEach(function (v) {
      nodos.push(viajeSuelto(t, lang, base, idAgencia, v, absoluta(base, 'assets/og/' + v.pagina.replace(/^destino-/, '') + '.jpg')));
    });
  }
  if (/^destino-/.test(clave)) {
    const destino = {
      '@type': 'TouristDestination', '@id': url + '#destino', url: url,
      name: texto(t, NOMBRE_EN_MIGAS[clave] || ''), description: texto(t, clave + '.meta.descripcion'),
      image: imagen, containedInPlace: { '@type': 'Country', name: 'Venezuela' }
    };
    nodos.push(destino);
    pagina.about = { '@id': url + '#destino' };
    if (clave === 'destino-roques') {
      nodos.push({
        '@type': 'TouristTrip', '@id': url + '#viaje', name: texto(t, 'destino-roques.hero.span'),
        description: texto(t, 'destino-roques.hero.p'), url: url, image: imagen, inLanguage: lang,
        provider: { '@id': idAgencia }, itinerary: { '@type': 'Place', '@id': url + '#destino' }
      });
    }
  }
  if (clave === 'ricky') {
    const ricky = {
      '@type': 'Person', '@id': idRicky, name: 'Ricky Waterman', alternateName: 'Ricardo Parada',
      description: texto(t, 'ricky.meta.descripcion'), image: base + '/assets/ricky-waterman.webp',
      url: url, worksFor: { '@id': idAgencia }, nationality: { '@type': 'Country', name: 'Venezuela' },
      homeLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Wien', addressCountry: 'AT' } },
      knowsAbout: ['Kitesurfing', 'Windsurfing', 'Wingfoil', 'Surfing', 'Stand up paddle', 'Travel'], sameAs: REDES
    };
    const rol = texto(t, 'tripulacion.ricky-waterman.div'); if (rol) ricky.jobTitle = rol;
    nodos.push(ricky);
    pagina.mainEntity = { '@id': idRicky };
  }
  if (clave === 'tripulacion') {
    nodos.push(persona(t, base, idRicky, 'Ricky Waterman', 'tripulacion.ricky-waterman.div', 'tripulacion.ricky-waterman.p', idAgencia, { alternateName: 'Ricardo Parada' }));
    nodos.push(persona(t, base, url + '#pedro', texto(t, 'tripulacion.pedro.h2') || 'Pedro', 'tripulacion.pedro.div', 'tripulacion.pedro.p', idAgencia));
    nodos.push(persona(t, base, url + '#carlos', texto(t, 'tripulacion.carlos.h2') || 'Carlos', 'tripulacion.carlos.div', 'tripulacion.carlos.p', idAgencia));
    pagina.mainEntity = [{ '@id': idRicky }, { '@id': url + '#pedro' }, { '@id': url + '#carlos' }];
  }

  // Preguntas frecuentes: las mismas que se ven en la página.
  const faq = preguntas(t, clave).filter(function (p) { return p.q && p.a; });
  if (faq.length) {
    nodos.push({
      '@type': 'FAQPage', '@id': url + '#faq', url: url, inLanguage: lang,
      mainEntity: faq.map(function (p) { return { '@type': 'Question', name: p.q, acceptedAnswer: { '@type': 'Answer', text: p.a } }; })
    });
  }

  nodos.splice(2, 0, pagina);
  return { '@context': 'https://schema.org', '@graph': nodos };
}

/* JSON-LD listo para pegar en un <script>. '' si no hay dirección (no se pueden
   escribir URLs completas) o la página no debe indexarse. */
function jsonLd(clave, lang, origen, cfg) {
  if (!origen || (cfg && /noindex/i.test(cfg.robots || ''))) return '';
  try {
    return JSON.stringify(grafo(clave, lang, origen, cfg), null, 2).replace(/</g, '\\u003c');
  } catch (err) {
    console.error('No se pudieron generar los datos estructurados de ' + clave + ' (' + lang + '):', err.message);
    return '';
  }
}

/* ------------------------------ llms.txt ------------------------------ */
const IDIOMA_LLMS = 'en';
const ETIQUETA_IDIOMA = { en: 'English', de: 'Deutsch', es: 'Español' };

const ORDEN_PAGINAS = ['index', 'destinos', 'destino-caracas', 'destino-choroni', 'destino-margarita', 'destino-coche',
  'destino-roques', 'destino-canaima', 'ricky', 'tripulacion', 'tienda'];
function paginasIndexables(paginas) {
  const posicion = function (c) { const i = ORDEN_PAGINAS.indexOf(c); return i === -1 ? 99 : i; };
  return Object.keys(paginas)
    .filter(function (c) { return !/noindex/i.test(paginas[c].robots || ''); })
    .sort(function (a, b) { return posicion(a) - posicion(b); });
}

function llmsTxt(origen, paginas) {
  const base = origen.replace(/\/+$/, '');
  const t = contenido.textos(IDIOMA_LLMS);
  const L = [];
  L.push('# ' + NOMBRE);
  L.push('');
  L.push('> ' + texto(t, 'index.datos-estructurados.descripcion-ficha'));
  L.push('');
  L.push('About the founder: ' + texto(t, 'index.ricky-banner.p'));
  L.push('');
  L.push('The website is available in English, German and Spanish. Prices are in US dollars with an approximate euro equivalent. Dates, and the price of the water sports activities, are still to be confirmed; ask on WhatsApp.');
  L.push('');
  L.push('## Key facts: 15-day tour');
  datos(t, 'destinos').forEach(function (d) { L.push('- ' + d.k + ': ' + d.v); });
  L.push('');
  L.push('## Contact');
  L.push('- WhatsApp: https://wa.me/' + WHATSAPP);
  L.push('- Instagram: ' + REDES[0]);
  L.push('');
  ['en', 'de', 'es'].forEach(function (lang) {
    const tl = contenido.textos(lang);
    L.push('## Pages (' + ETIQUETA_IDIOMA[lang] + ')');
    paginasIndexables(paginas).forEach(function (c) {
      const titulo = sinMarca(texto(tl, c + '.meta.titulo')) || c;
      const desc = texto(tl, c + '.meta.descripcion');
      L.push('- [' + titulo + '](' + base + idiomas.ruta(c, lang) + ')' + (desc ? ': ' + desc : ''));
    });
    L.push('');
  });
  L.push('## Full text');
  L.push('- [llms-full.txt](' + base + '/llms-full.txt): all key facts, itinerary and frequently asked questions in English, German and Spanish.');
  return L.join('\n') + '\n';
}

const DIAS_ITINERARIO = ['li-4', 'li-5', 'li-6', 'li-7', 'li-11', 'li-12', 'li-13', 'li-14', 'li-15', 'li-19', 'li-20', 'li-21', 'li-22', 'li-23', 'li-24'];

function llmsFull(origen, paginas) {
  const base = origen.replace(/\/+$/, '');
  const L = [];
  L.push('# ' + NOMBRE + ' — full text / Volltext / Texto completo');
  L.push('');
  L.push('Source: ' + base + '/ . Generated from the website content; always check the page itself for the latest information.');
  L.push('');
  ['en', 'de', 'es'].forEach(function (lang) {
    const t = contenido.textos(lang);
    L.push('# ' + ETIQUETA_IDIOMA[lang].toUpperCase());
    L.push('');
    paginasIndexables(paginas).forEach(function (c) {
      L.push('## ' + (sinMarca(texto(t, c + '.meta.titulo')) || c));
      L.push(base + idiomas.ruta(c, lang));
      L.push('');
      const desc = texto(t, c + '.meta.descripcion'); if (desc) { L.push(desc); L.push(''); }
      if (c === 'index') { L.push(texto(t, 'index.ricky-banner.p')); L.push(''); }
      if (c === 'destinos') {
        L.push(texto(t, 'destinos.tour.p') + ' ' + texto(t, 'destinos.tour.p-2') + ' ' + texto(t, 'destinos.tour.p-3') + ' ' + texto(t, 'destinos.tour.p-4'));
        L.push('');
        const d = datos(t, 'destinos');
        if (d.length) { L.push('### ' + texto(t, 'destinos.datos.h2')); d.forEach(function (x) { L.push('- ' + x.k + ': ' + x.v); }); L.push(''); }
        L.push('### ' + texto(t, 'destinos.itinerario.h2'));
        DIAS_ITINERARIO.forEach(function (k) { const x = texto(t, 'destinos.itinerario.' + k); if (x) L.push('- ' + x); });
        L.push('');
      }
      const f = preguntas(t, c);
      if (f.length) {
        L.push('### ' + texto(t, c + '.faq.h2'));
        f.forEach(function (p) { L.push('**' + p.q + '**'); L.push(p.a); L.push(''); });
      }
    });
  });
  return L.join('\n') + '\n';
}

/* ---------------------------- sitemap: lastmod ---------------------------- */
// Fecha (AAAA-MM-DD) del cambio más reciente en lo que forma las páginas: textos,
// configuración y plantillas. En Railway coincide con el último despliegue.
function ultimaModificacion() {
  let max = 0;
  function mira(ruta) {
    try {
      const st = fs.statSync(ruta);
      if (st.isDirectory()) fs.readdirSync(ruta).forEach(function (f) { mira(path.join(ruta, f)); });
      else if (st.mtimeMs > max) max = st.mtimeMs;
    } catch (e) { /* un archivo que no se puede leer no cuenta */ }
  }
  ['data/contenido.json', 'contenido-paginas.json', 'views'].forEach(function (r) { mira(path.join(RAIZ, r)); });
  return new Date(max || Date.now()).toISOString().slice(0, 10);
}

module.exports = {
  jsonLd: jsonLd,
  grafo: grafo,
  contarBloques: contarBloques,
  llmsTxt: llmsTxt,
  llmsFull: llmsFull,
  ultimaModificacion: ultimaModificacion,
  preguntas: preguntas,
  datos: datos,
  numero: numero,
  IMAGEN_DEFECTO: IMAGEN_DEFECTO
};
