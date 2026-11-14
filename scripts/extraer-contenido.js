/* Saca los textos de las plantillas (views/) a data/contenido.json y deja en
   su lugar una llamada t('clave'). Fase 1 del Plan V2.

   Idempotente: lo que ya es una llamada a t() no se vuelve a extraer.
   Se verifica renderizando las 8 páginas antes y después: el HTML generado
   debe ser idéntico byte a byte.

   Reglas de extracción:
   - Se extrae el HTML interior de un elemento de texto (h1-h5, p, li, a, span,
     button, div, small, strong, em, summary, blockquote, td, th, label,
     figcaption) cuando tiene texto propio y no contiene otro bloque dentro.
     Un <p> con <strong> dentro sale entero, marcado como html.
   - Se extraen los atributos alt, title, aria-label y placeholder.
   - No se entra en <script>, <style> ni <svg> (el lettering de las camisas es
     dibujo, no contenido).
   - La clave es pagina.seccion.etiqueta[-n]. La sección sale del último
     comentario HTML visto, que es como ya están organizadas las plantillas.

   Uso: node scripts/extraer-contenido.js --simular   (solo informa)
        node scripts/extraer-contenido.js             (aplica) */
'use strict';
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const RUTA_JSON = path.join(RAIZ, 'data/contenido.json');
const RUTA_PAGINAS = path.join(RAIZ, 'contenido-paginas.json');
const SIMULAR = process.argv.includes('--simular');

const ETIQUETAS_TEXTO = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'p', 'li', 'a', 'span', 'button',
  'div', 'small', 'strong', 'em', 'summary', 'blockquote', 'td', 'th', 'label', 'figcaption']);
const ETIQUETAS_BLOQUE = new Set(['div', 'p', 'section', 'article', 'main', 'header', 'footer',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'details', 'summary', 'blockquote', 'video',
  'svg', 'button', 'table', 'tr', 'td', 'th', 'form', 'figure', 'nav', 'aside']);
const ETIQUETAS_VACIAS = new Set(['img', 'br', 'hr', 'meta', 'link', 'input', 'source', 'path',
  'circle', 'rect', 'line', 'polyline', 'polygon', 'use', 'track', 'wbr', 'area', 'base', 'col',
  'embed', 'param']);
const SALTAR_SUBARBOL = new Set(['script', 'style', 'svg']);
const ATRIBUTOS = ['alt', 'title', 'aria-label', 'placeholder'];
// Las tallas son etiquetas de interfaz que no se traducen; se quedan en la plantilla.
const OMITIR_VALOR = /^(XS|S|M|L|XL|XXL)$/;
// Un valor sin ninguna letra ni cifra es un icono (los emoji de las rejillas
// de información): es decoración, no contenido, y no se traduce.
const SIN_LETRAS = /[\p{L}\p{N}]/u;

const SENTINELA = '@@NJK';

/* ------------- proteger las etiquetas de nunjucks ------------- */
function proteger(src) {
  if (src.includes(SENTINELA)) throw new Error('La plantilla ya contiene ' + SENTINELA);
  const trozos = [];
  const txt = src.replace(/\{[{%#][\s\S]*?[}%#]\}/g, function (m) {
    trozos.push(m);
    return SENTINELA + (trozos.length - 1) + '@@';
  });
  return { txt: txt, trozos: trozos };
}
function restaurar(txt, trozos) {
  return txt.replace(/@@NJK(\d+)@@/g, function (_, i) { return trozos[Number(i)]; });
}
function tienePlaceholder(s) { return s.indexOf(SENTINELA) !== -1; }

/* ---------------------------- parser ---------------------------- */
function parsear(txt) {
  const raiz = { tipo: 'raiz', etiqueta: '', hijos: [] };
  const pila = [raiz];
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9]*)\s*>|<([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let m;
  let pos = 0;

  function texto(ini, fin) {
    if (fin > ini) {
      pila[pila.length - 1].hijos.push({ tipo: 'texto', valor: txt.slice(ini, fin) });
    }
  }

  while ((m = re.exec(txt))) {
    texto(pos, m.index);
    pos = re.lastIndex;
    const padre = pila[pila.length - 1];

    if (m[0].slice(0, 4) === '<!--') {
      padre.hijos.push({ tipo: 'comentario', valor: m[0].slice(4, -3).trim() });
      continue;
    }
    if (m[1]) {
      const et = m[1].toLowerCase();
      let i = pila.length - 1;
      while (i > 0 && pila[i].etiqueta !== et) i--;
      if (i > 0) {
        for (let j = pila.length - 1; j >= i; j--) {
          pila[j].finInterior = j === i ? m.index : m.index;
        }
        pila.length = i;
      }
      continue;
    }
    const et = m[2].toLowerCase();
    const nodo = {
      tipo: 'elemento',
      etiqueta: et,
      attrs: m[3] || '',
      iniApertura: m.index,
      finApertura: pos,
      iniInterior: pos,
      finInterior: pos,
      hijos: []
    };
    padre.hijos.push(nodo);
    const autoCierre = /\/\s*$/.test(nodo.attrs);
    if (!ETIQUETAS_VACIAS.has(et) && !autoCierre) pila.push(nodo);
  }
  texto(pos, txt.length);
  // Lo que quedara abierto se cierra al final del archivo.
  for (let j = pila.length - 1; j > 0; j--) pila[j].finInterior = txt.length;
  return raiz;
}

function slug(s) {
  return s.replace(/=+/g, ' ')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'general';
}
function tieneTextoPropio(n) {
  return n.hijos.some(function (h) { return h.tipo === 'texto' && /\S/.test(h.valor); });
}
function contieneBloque(n) {
  return n.hijos.some(function (h) {
    return h.tipo === 'elemento' && (ETIQUETAS_BLOQUE.has(h.etiqueta) || contieneBloque(h));
  });
}

/* ------------------------ extraer un archivo ------------------------ */
function extraer(archivo, pagina, seccionFija, contenido, informe) {
  const src = fs.readFileSync(archivo, 'utf8');
  const prot = proteger(src);
  const txt = prot.txt;
  const raiz = parsear(txt);
  const reemplazos = [];
  const contadores = {};
  let seccion = seccionFija || 'general';
  let etiquetaSeccion = seccionFija || 'general';
  const rel = path.relative(RAIZ, archivo);

  function clavePara(sufijo) {
    const base = pagina + '.' + seccion + '.' + sufijo;
    contadores[base] = (contadores[base] || 0) + 1;
    return contadores[base] === 1 ? base : base + '-' + contadores[base];
  }
  function guardar(clave, valorProtegido) {
    const valor = restaurar(valorProtegido, prot.trozos).replace(/\s+/g, ' ').trim();
    if (contenido[clave] && contenido[clave].es !== valor) informe.conflictos.push(clave);
    contenido[clave] = {
      es: valor,
      de: '',
      en: '',
      tipo: /</.test(valor) ? 'html' : 'texto',
      seccion: pagina + ' · ' + etiquetaSeccion
    };
    return valor;
  }
  // Con marcado o entidades hace falta | safe; sin ellos se deja escapar.
  function filtro(valor) { return /[<&]/.test(valor) ? " | safe" : ''; }

  function recorrer(n) {
    for (const h of n.hijos) {
      if (h.tipo === 'comentario') {
        const limpio = h.valor.replace(/=+/g, '').trim();
        if (limpio && !seccionFija) { etiquetaSeccion = limpio; seccion = slug(limpio); }
        continue;
      }
      if (h.tipo !== 'elemento') continue;
      if (SALTAR_SUBARBOL.has(h.etiqueta)) {
        if (h.etiqueta === 'svg') informe.svgOmitidos.push(rel);
        continue;
      }

      // --- atributos de texto: se reescribe la etiqueta de apertura completa
      let attrs = h.attrs;
      let cambiados = 0;
      ATRIBUTOS.forEach(function (attr) {
        const re = new RegExp('(\\s' + attr.replace('-', '\\-') + '=")([^"]*)(")');
        const mm = attrs.match(re);
        if (!mm) return;
        const bruto = mm[2];
        if (!bruto.trim() || tienePlaceholder(bruto)) return;
        const clave = clavePara(h.etiqueta + '-' + attr);
        const valor = guardar(clave, bruto);
        if (/[&<>']/.test(valor)) informe.atributosEspeciales.push(clave + ' = ' + valor);
        attrs = attrs.replace(re, mm[1] + "{{ t('" + clave + "')" + filtro(valor) + " }}" + mm[3]);
        cambiados++;
      });
      if (cambiados) {
        reemplazos.push({
          ini: h.iniApertura,
          fin: h.finApertura,
          con: '<' + h.etiqueta + attrs + '>'
        });
      }

      // --- texto interior
      const interior = txt.slice(h.iniInterior, h.finInterior);
      const yaExtraido = /\{\{\s*t\(/.test(interior);
      const esHoja = ETIQUETAS_TEXTO.has(h.etiqueta) && tieneTextoPropio(h) && !contieneBloque(h);

      if (esHoja && !tienePlaceholder(interior) && !yaExtraido) {
        const limpio = interior.replace(/\s+/g, ' ').trim();
        if (OMITIR_VALOR.test(limpio)) { informe.omitidos.push(limpio); continue; }
        if (!SIN_LETRAS.test(limpio)) { informe.iconos.push(limpio); continue; }
        const clave = clavePara(h.etiqueta);
        const valor = guardar(clave, interior);
        if (/<(img|i |i>|svg)/.test(valor)) informe.conMarcado.push(clave);
        if (limpio.length <= 3) informe.cortos.push(clave + ' = ' + limpio);
        // Se conserva el espacio de los bordes para no alterar el HTML.
        const izq = interior.match(/^\s*/)[0];
        const der = interior.match(/\s*$/)[0];
        reemplazos.push({
          ini: h.iniInterior,
          fin: h.finInterior,
          con: izq + "{{ t('" + clave + "')" + filtro(valor) + " }}" + der
        });
        continue;
      }
      if (ETIQUETAS_TEXTO.has(h.etiqueta) && tieneTextoPropio(h) && contieneBloque(h) && !yaExtraido) {
        const directo = h.hijos.filter(function (x) { return x.tipo === 'texto' && /\S/.test(x.valor); })
          .map(function (x) { return x.valor.replace(/\s+/g, ' ').trim(); }).join(' | ');
        informe.textoSuelto.push(rel + ': <' + h.etiqueta + '> "' + directo.slice(0, 70) + '"');
      }
      recorrer(h);
    }
  }
  recorrer(raiz);

  reemplazos.sort(function (a, b) { return b.ini - a.ini; });
  let salida = txt;
  for (const r of reemplazos) salida = salida.slice(0, r.ini) + r.con + salida.slice(r.fin);
  salida = restaurar(salida, prot.trozos);
  informe.porArchivo.push(rel + ': ' + reemplazos.length);
  if (!SIMULAR && reemplazos.length) fs.writeFileSync(archivo, salida, 'utf8');
}

/* ----------------------------- principal ----------------------------- */
const contenido = fs.existsSync(RUTA_JSON) ? JSON.parse(fs.readFileSync(RUTA_JSON, 'utf8')) : {};
const informe = {
  porArchivo: [], conflictos: [], atributosEspeciales: [], conMarcado: [],
  cortos: [], omitidos: [], iconos: [], textoSuelto: [], svgOmitidos: []
};

const paginas = JSON.parse(fs.readFileSync(RUTA_PAGINAS, 'utf8'));

// Metadatos SEO: salen de contenido-paginas.json a la base de contenido.
Object.keys(paginas).forEach(function (clave) {
  ['titulo', 'descripcion', 'og_titulo', 'og_desc'].forEach(function (campo) {
    const v = paginas[clave][campo];
    if (v) {
      contenido[clave + '.meta.' + campo] = {
        es: v, de: '', en: '', tipo: 'texto', seccion: clave + ' · Metadatos (SEO)'
      };
    }
  });
});

[['nav', 'nav'], ['menu-movil', 'menu-movil'], ['footer', 'footer']].forEach(function (p) {
  extraer(path.join(RAIZ, 'views/parciales', p[0] + '.njk'), 'comun', p[1], contenido, informe);
});
extraer(path.join(RAIZ, 'views/base.njk'), 'comun', 'base', contenido, informe);
Object.keys(paginas).forEach(function (clave) {
  extraer(path.join(RAIZ, 'views/paginas', clave + '.njk'), clave, null, contenido, informe);
});

if (!SIMULAR) {
  fs.mkdirSync(path.dirname(RUTA_JSON), { recursive: true });
  fs.writeFileSync(RUTA_JSON, JSON.stringify(contenido, null, 2) + '\n', 'utf8');
}

const claves = Object.keys(contenido);
const palabras = claves.reduce(function (n, k) {
  return n + contenido[k].es.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length;
}, 0);
console.log((SIMULAR ? '[SIMULACION] ' : '') + 'claves: ' + claves.length + ' · palabras: ' + palabras);
informe.porArchivo.forEach(function (l) { console.log('  ' + l); });

function lista(titulo, arr) {
  if (!arr.length) return;
  console.log('\n' + titulo + ' (' + arr.length + ')');
  arr.slice(0, 40).forEach(function (x) { console.log('  - ' + x); });
  if (arr.length > 40) console.log('  ... y ' + (arr.length - 40) + ' más');
}
lista('CONFLICTOS (misma clave, otro valor)', informe.conflictos);
lista('Atributos con caracteres especiales', informe.atributosEspeciales);
lista('Valores con marcado dentro (icono o imagen)', informe.conMarcado);
lista('Valores de 3 caracteres o menos', informe.cortos);
lista('Omitidos: tallas', Array.from(new Set(informe.omitidos)));
lista('Omitidos: iconos sin letras (decoracion)', Array.from(new Set(informe.iconos)));
lista('Texto propio NO extraido (mezclado con bloques)', informe.textoSuelto);
lista('SVG omitidos (lettering, es dibujo)', Array.from(new Set(informe.svgOmitidos)));
