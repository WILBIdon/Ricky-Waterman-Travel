/* Idiomas de la web (fase 3).

   Dónde vive cada idioma:
     español  ->  en la raíz, igual que siempre:  /  /destinos.html  /destino-coche.html
     alemán   ->  /de/   /de/destinos.html  ...
     inglés   ->  /en/   /en/destinos.html  ...
   (/es/... redirige a la raíz: el español ya tiene su dirección y duplicarla
   solo confundiría a Google.)

   Por qué el español sigue en la raíz: son las direcciones que ya están
   indexadas y compartidas. Moverlas obligaría a redirecciones y a empezar de
   cero con el posicionamiento.

   Las plantillas escriben los enlaces en relativo ("destinos.html",
   "assets/foto.webp"), que solo funciona colgando de la raíz. Para las páginas
   bajo /de/ o /en/ se reescriben, ya con el HTML hecho, a direcciones que no
   dependen de dónde esté la página. Así las plantillas no cambian y no hay
   forma de que un enlace se olvide de su prefijo. */
'use strict';

const IDIOMAS = ['de', 'en', 'es'];          // orden en los selectores: alemán primero
const IDIOMA_RAIZ = 'es';                    // el que vive sin prefijo
const IDIOMA_X_DEFAULT = 'en';               // para quien no habla ninguno de los tres
const NOMBRES = { es: 'Español', de: 'Deutsch', en: 'English' };
const OG_LOCALE = { es: 'es_ES', de: 'de_DE', en: 'en_US' };

function esIdioma(codigo) { return IDIOMAS.indexOf(codigo) !== -1; }

/* Dirección de una página en un idioma. La portada es la raíz del idioma. */
function ruta(clave, idioma) {
  const lang = esIdioma(idioma) ? idioma : IDIOMA_RAIZ;
  const prefijo = lang === IDIOMA_RAIZ ? '' : '/' + lang;
  if (clave === 'index') return prefijo + '/';
  return prefijo + '/' + clave + '.html';
}

/* Idioma que marca el principio de una dirección: /de/..., /en/... (o /es/...). */
function idiomaDeRuta(path) {
  const m = /^\/(de|en|es)(\/|$)/.exec(path || '');
  return m ? m[1] : IDIOMA_RAIZ;
}

/* Reescribe enlaces entre páginas y recursos de un HTML ya renderizado para que
   funcionen desde cualquier dirección.
     - assets/...            -> /assets/...        (src, href, poster, data-*, url())
     - destinos.html#x       -> /de/destinos.html#x
     - index.html            -> /de/
   No toca los enlaces externos, los anclas sueltas (#deportes) ni los /ya-absolutos. */
function absolutizar(html, idioma, paginas) {
  const nombres = paginas instanceof Set ? paginas : new Set(paginas);
  return html
    .replace(/(\s[\w:-]+=")assets\//g, '$1/assets/')
    .replace(/(url\(\s*['"]?)assets\//g, '$1/assets/')
    .replace(/(\shref=")([a-z0-9-]+)\.html(#[^"]*)?"/g, function (todo, abre, nombre, ancla) {
      if (!nombres.has(nombre)) return todo;
      return abre + ruta(nombre, idioma) + (ancla || '') + '"';
    });
}

module.exports = {
  IDIOMAS: IDIOMAS,
  IDIOMA_RAIZ: IDIOMA_RAIZ,
  IDIOMA_X_DEFAULT: IDIOMA_X_DEFAULT,
  NOMBRES: NOMBRES,
  OG_LOCALE: OG_LOCALE,
  esIdioma: esIdioma,
  ruta: ruta,
  idiomaDeRuta: idiomaDeRuta,
  absolutizar: absolutizar
};
