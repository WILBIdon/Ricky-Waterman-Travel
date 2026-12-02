/* Saneado del HTML que se escribe desde el panel. Fase 2 del Plan V2.

   Por qué hace falta: algunos textos se insertan en la página SIN escapar
   (`{{ t('clave') | safe }}`), porque llevan <strong>, enlaces o iconos. Si el
   panel dejara guardar cualquier cosa ahí, quien entrara al panel podría meter
   un <script> y ejecutarlo en el navegador de todos los visitantes.

   Qué claves se sanean: NO se fía de la columna `tipo` de la base. Se vio que
   16 claves marcadas como "texto" se insertan con `| safe` en las plantillas.
   Se lee de las propias plantillas cuáles van sin escapar, y esas (más las de
   tipo html) pasan por el saneador. Así, si mañana una plantilla cambia, el
   saneado la sigue sin que nadie se acuerde de actualizar una lista. */
'use strict';
const fs = require('fs');
const path = require('path');
const sanitizeHtml = require('sanitize-html');

const DIR_VISTAS = path.join(__dirname, '..', 'views');

// Solo lo que ya usa el contenido real: negrita, cursiva, salto, icono,
// enlace y un span/small para color. Nada de img, script, iframe, form…
const VARIABLES_CSS = '(gold|coral|mango|turq|turq-soft|sand|paper|ocean|deep|ink)';

const OPCIONES = {
  allowedTags: ['strong', 'b', 'em', 'i', 'br', 'span', 'small', 'a'],
  allowedAttributes: {
    a: ['href', 'style', 'target', 'rel'],
    i: ['class', 'style'],
    span: ['style'],
    strong: ['style'],
    b: ['style'],
    em: ['style'],
    small: ['style']
  },
  // Los iconos son Font Awesome: fa-solid, fa-brands, fa-whatsapp…
  allowedClasses: { i: ['fa-solid', 'fa-brands', 'fa-regular', 'fa-*'] },
  allowedStyles: {
    '*': {
      color: [/^#[0-9a-f]{3,8}$/i, new RegExp('^var\\(--' + VARIABLES_CSS + '\\)$')],
      'font-weight': [/^(normal|bold|[1-9]00)$/],
      'margin-right': [/^\d{1,3}px$/],
      'margin-left': [/^\d{1,3}px$/]
    }
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  // Un enlace externo no debe poder manejar la pestaña de origen.
  transformTags: {
    a: function (tagName, attribs) {
      if (/^https?:/i.test(attribs.href || '')) {
        return {
          tagName: 'a',
          attribs: Object.assign({}, attribs, { target: '_blank', rel: 'noopener noreferrer' })
        };
      }
      const limpios = Object.assign({}, attribs);
      delete limpios.target;
      delete limpios.rel;
      return { tagName: 'a', attribs: limpios };
    }
  }
};

function sanitizar(html) {
  return sanitizeHtml(String(html), OPCIONES);
}

/* Claves que alguna plantilla inserta sin escapar: t('clave') | safe */
function leerClavesSinEscapar() {
  const claves = new Set();
  function recorrer(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
      const ruta = path.join(dir, e.name);
      if (e.isDirectory()) return recorrer(ruta);
      if (!e.name.endsWith('.njk')) return;
      const texto = fs.readFileSync(ruta, 'utf8');
      const re = /t\(\s*['"]([^'"]+)['"]\s*\)\s*\|\s*safe/g;
      let m;
      while ((m = re.exec(texto))) claves.add(m[1]);
    });
  }
  recorrer(DIR_VISTAS);
  return claves;
}

const sinEscapar = leerClavesSinEscapar();

function seSanitiza(clave, tipo) {
  return tipo === 'html' || sinEscapar.has(clave);
}

/* Para avisar de que se quitó algo: se cuentan etiquetas y atributos antes y
   después. Comparar los textos no sirve: &laquo; pasa a « y sería un falso
   aviso en cada edición normal. */
function contarMarcado(s) {
  return (s.match(/<[a-z]/gi) || []).length + (s.match(/\s[a-z-]+\s*=/gi) || []).length;
}
function seQuitoMarcado(antes, despues) {
  return contarMarcado(antes) !== contarMarcado(despues);
}

module.exports = {
  sanitizar: sanitizar,
  seSanitiza: seSanitiza,
  seQuitoMarcado: seQuitoMarcado,
  clavesSinEscapar: function () { return Array.from(sinEscapar); }
};
