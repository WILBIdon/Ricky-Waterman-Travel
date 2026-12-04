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
const idiomas = require('./lib/idiomas');
const seo = require('./lib/seo');

/* Versión de los archivos que el navegador guarda un año (CSS y JS, ver server.js).
   Sale del PROPIO CONTENIDO del archivo: cuando se cambia el CSS o el JS cambia sola,
   y los móviles que ya tenían la web piden el nuevo. Antes era un número a mano
   ('3.7') que nadie subía, y los móviles se quedaban con el CSS viejo durante un año. */
function versionDe(archivos) {
  const h = require('crypto').createHash('sha1');
  archivos.forEach(function (f) {
    try { h.update(fs.readFileSync(path.join(__dirname, f))); } catch (e) { h.update(f); }
  });
  return h.digest('hex').slice(0, 10);
}
const VERSION_CSS = versionDe(['assets/css/styles.css', 'assets/css/iconos.css']);
const VERSION_SHOP = versionDe(['assets/js/shop.js']);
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

/* Textos que shop.js necesita para armar el mensaje de WhatsApp de una camisa.
   Salen de la base (editables y traducidos) y viajan en la propia página. El
   "<" se escapa para que un texto nunca pueda cerrar el <script>. */
function textosTienda(t) {
  return JSON.stringify({
    saludo: t('tienda.pedido.saludo'),
    modelo: t('tienda.pedido.modelo'),
    talla: t('tienda.pedido.talla'),
    color: t('tienda.pedido.color'),
    precio: t('tienda.pedido.precio'),
    cierre: t('tienda.pedido.cierre'),
    camisa: t('tienda.pedido.camisa-generica')
  }).replace(/</g, '\\u003c');
}

/* Se renderiza en dos pasos: primero el cuerpo de la página, después la base
   con ese cuerpo ya resuelto. Hace falta porque base.njk inserta el cuerpo con
   `| safe`, y nunjucks no vuelve a procesar una cadena insertada: si el cuerpo
   llegara en crudo, sus llamadas a t() se verían literales en la web.

   opciones.origen    -> "https://dominio" para las direcciones absolutas
                         (canonical, hreflang, imagen al compartir). Sin él,
                         esas etiquetas no se escriben.
   opciones.absoluto  -> reescribe enlaces y recursos aunque sea español (lo
                         usan las páginas de error, que se sirven desde
                         cualquier dirección). Alemán e inglés lo llevan siempre. */
function render(clave, idioma, opciones) {
  const cfg = paginas[clave];
  if (!cfg) return null;
  const opc = opciones || {};
  const lang = idiomas.esIdioma(idioma) ? idioma : contenido.IDIOMA_RESPALDO;
  const t = contenido.textos(lang);
  const origen = (opc.origen || '').replace(/\/+$/, '');

  // Enlaces a la misma página en cada idioma (selector, hreflang, sugerencia).
  const versiones = idiomas.IDIOMAS.map(function (codigo) {
    return {
      codigo: codigo,
      nombre: idiomas.NOMBRES[codigo],
      href: idiomas.ruta(clave, codigo),
      actual: codigo === lang
    };
  });

  const ctx = Object.assign({}, cfg, meta(clave, t), {
    pagina: clave,
    t: t,
    idioma: lang,
    og_locale: idiomas.OG_LOCALE[lang],
    versiones: versiones,
    origen: origen,
    canonical: origen && !opc.sinCanonical ? origen + idiomas.ruta(clave, lang) : '',
    hreflang: origen && !opc.sinCanonical ? versiones.map(function (v) {
      return { codigo: v.codigo, href: origen + v.href };
    }).concat([{ codigo: 'x-default', href: origen + idiomas.ruta(clave, idiomas.IDIOMA_X_DEFAULT) }]) : [],
    // Solo en español: aviso para quien llega con el navegador en alemán o inglés.
    sugerencia_de: lang === idiomas.IDIOMA_RAIZ ? { href: idiomas.ruta(clave, 'de'), t: contenido.textos('de') } : null,
    sugerencia_en: lang === idiomas.IDIOMA_RAIZ ? { href: idiomas.ruta(clave, 'en'), t: contenido.textos('en') } : null,
    wa_mensaje: encodeURIComponent(t(cfg.wa_clave)),
    // Datos estructurados (Schema.org) de la página, en su idioma (lib/seo.js).
    jsonld: seo.jsonLd(clave, lang, origen, cfg),
    n_datos: seo.contarBloques(clave).n_datos,
    n_faq: seo.contarBloques(clave).n_faq,
    og_imagen_defecto: seo.IMAGEN_DEFECTO,
    tienda_js: cfg.usa_shop ? textosTienda(t) : '',
    whatsapp: WHATSAPP,
    email: EMAIL,
    version_css: VERSION_CSS,
    version_shop: VERSION_SHOP
  });
  ctx.cuerpo = env.render('paginas/' + clave + '.njk', ctx);
  // Las fotos que Ricky cambió en el panel se sustituyen aquí, en el HTML ya
  // hecho: las plantillas y el diseño no se tocan (ver lib/medios.js).
  let html = medios.aplicar(env.render('base.njk', ctx));
  // La imagen al compartir en redes tiene que ser una dirección completa. Va después
  // de aplicar las fotos cambiadas, que la reconocen mientras sea relativa.
  if (origen) {
    html = html.replace(/(<meta (?:property="og:image"|name="twitter:image") content=")([^"]*)"/g, function (todo, abre, valor) {
      return /^https?:/i.test(valor) ? todo : abre + origen + '/' + valor.replace(/^\/+/, '') + '"';
    });
  }
  if (lang !== idiomas.IDIOMA_RAIZ || opc.absoluto) html = idiomas.absolutizar(html, lang, claves);
  return html;
}

const claves = Object.keys(paginas);
module.exports = { render: render, claves: claves, paginas: paginas };

if (require.main === module) {
  const destino = process.argv[2] || path.join(__dirname, 'generado');
  const idioma = process.argv[3] || contenido.IDIOMA_RESPALDO;
  fs.mkdirSync(destino, { recursive: true });
  Object.keys(paginas).forEach(function (k) {
    fs.writeFileSync(path.join(destino, k + '.html'), render(k, idioma), 'utf8');
    console.log('  ' + k + '.html');
  });
}
