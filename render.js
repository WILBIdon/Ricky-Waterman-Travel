/* Renderiza las 8 páginas desde las plantillas.
   Mantiene las mismas URLs: /destino-roques.html, etc.

   Desde la fase 1 del Plan V2 los textos NO están en las plantillas: están en
   la base de contenido (lib/contenido.js), y la plantilla los pide con t().
   El idioma se pasa al renderizar; si falta una traducción se cae al español. */
const nunjucks = require('nunjucks');
const fs = require('fs');
const path = require('path');
const contenido = require('./lib/contenido');
const medios = require('./lib/medios');

const VERSION_CSS = '3.4';
const VERSION_SHOP = '1.0';
const WHATSAPP = '4367764216757';
// Correo de contacto. Opcional: si no hay variable EMAIL_CONTACTO en Railway, los botones
// "Escríbenos por correo" no se muestran (así nunca sale un enlace vacío).
const EMAIL = (process.env.EMAIL_CONTACTO || '').trim();

const env = nunjucks.configure(path.join(__dirname, 'views'), {
  autoescape: true,
  trimBlocks: false,
  lstripBlocks: false,
  // En producción se cachean las plantillas; en desarrollo se releen en cada petición.
  noCache: process.env.NODE_ENV !== 'production'
});

const paginas = JSON.parse(fs.readFileSync(path.join(__dirname, 'contenido-paginas.json'), 'utf8'));

/* Los metadatos (título, descripción, Open Graph) también son contenido
   traducible, así que salen de la base como el resto. Open Graph es opcional:
   si no hay clave propia, la plantilla cae al título y la descripción. */
function meta(clave, t) {
  const todo = contenido.todo();
  const opcional = function (campo) {
    const k = clave + '.meta.' + campo;
    return todo[k] ? t(k) : '';
  };
  return {
    titulo: opcional('titulo'),
    descripcion: opcional('descripcion'),
    og_titulo: opcional('og_titulo'),
    og_desc: opcional('og_desc')
  };
}

/* Se renderiza en dos pasos: primero el cuerpo de la página, después la base
   con ese cuerpo ya resuelto. Hace falta porque base.njk inserta el cuerpo con
   `| safe`, y nunjucks no vuelve a procesar una cadena insertada: si el cuerpo
   llegara en crudo, sus llamadas a t() se verían literales en la web. */
function render(clave, idioma) {
  const cfg = paginas[clave];
  if (!cfg) return null;
  const lang = idioma || contenido.IDIOMA_RESPALDO;
  const t = contenido.textos(lang);
  const ctx = Object.assign({}, cfg, meta(clave, t), {
    pagina: clave,
    t: t,
    idioma: lang,
    whatsapp: WHATSAPP,
    email: EMAIL,
    version_css: VERSION_CSS,
    version_shop: VERSION_SHOP
  });
  ctx.cuerpo = env.render('paginas/' + clave + '.njk', ctx);
  // Las fotos que Ricky cambió en el panel se sustituyen aquí, en el HTML ya
  // hecho: las plantillas y el diseño no se tocan (ver lib/medios.js).
  return medios.aplicar(env.render('base.njk', ctx));
}

module.exports = { render: render, claves: Object.keys(paginas) };

if (require.main === module) {
  const destino = process.argv[2] || path.join(__dirname, 'generado');
  const idioma = process.argv[3] || contenido.IDIOMA_RESPALDO;
  fs.mkdirSync(destino, { recursive: true });
  Object.keys(paginas).forEach(function (k) {
    fs.writeFileSync(path.join(destino, k + '.html'), render(k, idioma), 'utf8');
    console.log('  ' + k + '.html');
  });
}
