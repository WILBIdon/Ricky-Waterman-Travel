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
const { seSanitiza } = require('./lib/sanitizar');
const etiquetas = require('./lib/etiquetas-amigables');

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

/* ===================== Editor visual (complemento del panel) =====================

   El panel de /admin ya deja cambiar cualquier texto, pero en una lista de
   campos aparte, no sobre la página real. Esto añade esa segunda forma de
   editar, apoyada en lo que YA existe: la sesión del panel (lib/admin.js,
   sesionDe), el guardado real (PUT /admin/api/contenido/:clave) y el mismo
   saneado (lib/sanitizar.js). No duplica ninguno de los tres.

   La idea: ninguna de las llamadas a t() en las 11 plantillas cambia. Lo que
   cambia es QUÉ función se le pasa como `t` al contexto cuando la página se
   pide con sesión y `?editar=1`: en vez del t() normal, uno que envuelve el
   mismo texto en un <span data-clave="..."> para poder resaltarlo y
   editarlo en el sitio. Funciona porque nunjucks no vuelve a escapar un
   valor que ya es un nunjucks.runtime.SafeString, con o sin `| safe` en la
   plantilla (se comprobó antes de escribir esto). */

// Claves que vienen de un atributo (alt, title, aria-label...) o de
// metadatos (<head>, nunca dentro de <body>). Envolverlas en un <span>
// rompería el HTML, porque su valor real va DENTRO de un atributo o no se
// imprime con t() en la plantilla. Esas se editan aparte, en el panel de
// "textos ocultos" (panelCamposOcultos).
//
// No basta con mirar el nombre de la clave (`img-alt`, `button-aria-label`:
// la convención de scripts/extraer-contenido.js): claves escritas a mano
// para cosas más nuevas (`comun.idioma.etiqueta`, `index.hero.reproducir`)
// también son atributos y no siguen esa convención. Por eso, igual que
// lib/sanitizar.js con `| safe`, se lee de las PROPIAS plantillas qué
// claves son el valor completo de un atributo (`attr="{{ t('clave') }}"`):
// así, si mañana se escribe una clave nueva de este tipo, se detecta sola.
const PATRON_ATRIBUTO = /-(alt|title|aria-label|placeholder)$/;
function leerClavesDeAtributo() {
  const claves = new Set();
  const re = /=["']\{\{\s*t\(\s*['"]([^'"]+)['"]\s*\)(?:\s*\|\s*\w+)*\s*\}\}["']/g;
  (function recorrer(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
      const ruta = path.join(dir, e.name);
      if (e.isDirectory()) return recorrer(ruta);
      if (!e.name.endsWith('.njk')) return;
      const texto = fs.readFileSync(ruta, 'utf8');
      let m;
      while ((m = re.exec(texto))) claves.add(m[1]);
    });
  })(path.join(__dirname, 'views'));
  return claves;
}
const CLAVES_DE_ATRIBUTO = leerClavesDeAtributo();

function esCampoOculto(clave) {
  if (clave.indexOf('.meta.') !== -1) return true;
  if (CLAVES_DE_ATRIBUTO.has(clave)) return true;
  const ultimo = clave.split('.').pop().replace(/-\d+$/, '');
  return PATRON_ATRIBUTO.test(ultimo); // red de seguridad adicional, por si el escaneo no viera algún caso
}

function escaparHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* Envuelve el t() normal en uno que, para cada clave visible, devuelve el
   mismo texto metido en un <span>. seSanitiza() (lib/sanitizar.js) ya sabe,
   leyendo las propias plantillas, qué claves se insertan con `| safe`: esas
   conservan sus etiquetas (<strong>, enlaces...) tal cual; el resto se
   escapa, porque ahí sí podría llegar un "<" o un "&" sueltos del texto. */
function envolverParaEdicion(t, tipoDe) {
  return function tEditor(clave) {
    const valor = t(clave);
    if (esCampoOculto(clave)) return valor; // iría dentro de un atributo: sin <span>
    const html = seSanitiza(clave, tipoDe(clave));
    const interior = html ? valor : escaparHtml(valor);
    const atributos = 'data-clave="' + escaparHtml(clave) + '"' +
      ' data-tipo="' + (html ? 'html' : 'texto') + '"' +
      ' data-campo="' + escaparHtml(etiquetas.campoLegible(clave)) + '"';
    return new nunjucks.runtime.SafeString(
      '<span class="wm-editable" ' + atributos + '>' + interior + '</span>'
    );
  };
}

/* Las claves de atributos y de metadatos no se pueden resaltar sobre la
   página, así que se listan aparte, agrupadas por sección, en el panel
   desplegable "textos ocultos" de la barra del editor. */
function panelCamposOcultos(clavePagina, t, tipoDe) {
  const todo = contenido.todo();
  const prefijo = clavePagina + '.';
  const claves = Object.keys(todo).filter(function (k) {
    return k.indexOf(prefijo) === 0 && esCampoOculto(k);
  });
  if (claves.length === 0) return new nunjucks.runtime.SafeString('');
  const filas = claves.map(function (clave) {
    const entrada = todo[clave];
    const valor = t(clave);
    return '<div class="wm-oculto-campo">' +
      '<label>' + escaparHtml(etiquetas.seccionLegible(entrada.seccion)) + ' · ' +
        escaparHtml(etiquetas.campoLegible(clave)) + '</label>' +
      '<textarea data-clave="' + escaparHtml(clave) + '" data-tipo="' + (tipoDe(clave) === 'html' ? 'html' : 'texto') + '" rows="2">' +
        escaparHtml(valor) + '</textarea>' +
      '<div class="wm-fila-botones">' +
        '<button type="button" class="wm-guardar-campo">Guardar</button>' +
        '<span class="wm-estado"></span>' +
      '</div>' +
    '</div>';
  }).join('');
  return new nunjucks.runtime.SafeString(filas);
}

/* Marca cada <img> editable con su ruta canónica (assets/roques-g1.webp),
   para que el editor visual sepa qué foto es al hacer clic sobre ella —
   igual que lib/medios.js ya sabe, desde el mismo inventario (leído de las
   propias plantillas, no de una lista a mano).

   Tiene que correr ANTES de medios.aplicar(): ese paso sustituye el src por
   la URL de Storage si Ricky ya cambió esa foto, y en ese punto ya no se
   puede recuperar la ruta original del repo con la que escribe/restaura la
   API (PUT/DELETE /admin/api/medios?ruta=...). Por eso en render(), más
   abajo, esto corre sobre el HTML TODAVÍA crudo.

   La ruta se guarda codificada (encodeURIComponent: la barra desaparece)
   para que la propia sustitución de medios.aplicar() —que busca
   "assets/..." tal cual, entre comillas— no toque este atributo por error. */
const RE_IMG = /<img\b[^>]*>/gi;
const RE_SRC = /\bsrc\s*=\s*"([^"]*)"/i;
const RE_RUTA_IMG = /^\/?(assets\/[A-Za-z0-9._()-]+\.(?:webp|png|jpe?g|gif|avif))$/i;

function anotarFotos(html) {
  const rutasValidas = new Set(medios.inventario().map(function (f) { return f.ruta; }));
  return html.replace(RE_IMG, function (etiqueta) {
    const mSrc = RE_SRC.exec(etiqueta);
    const mRuta = mSrc && RE_RUTA_IMG.exec(mSrc[1]);
    if (!mRuta || !rutasValidas.has(mRuta[1])) return etiqueta; // no es una foto editable (ícono, svg...)

    const atributo = ' data-foto-ruta="' + encodeURIComponent(mRuta[1]) + '"';
    const mClase = /\bclass\s*=\s*"([^"]*)"/i.exec(etiqueta);
    let resultado = mClase
      ? etiqueta.replace(mClase[0], 'class="' + mClase[1] + ' wm-foto"')
      : etiqueta.replace(/^<img\b/i, '<img class="wm-foto"');
    return resultado.replace(/\/?>$/, atributo + '$&');
  });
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
                         cualquier dirección). Alemán e inglés lo llevan siempre.
   opciones.admin     -> solo lo pone server.js, y solo tras comprobar la
                         sesión real del panel (lib/admin.js, sesionDe). Un
                         visitante normal nunca pasa por aquí con esto en true.
   opciones.editar    -> junto con admin, activa el resaltado sobre la página
                         (?editar=1). Sin admin, se ignora. */
function render(clave, idioma, opciones) {
  const cfg = paginas[clave];
  if (!cfg) return null;
  const opc = opciones || {};
  const lang = idiomas.esIdioma(idioma) ? idioma : contenido.IDIOMA_RESPALDO;
  const t = contenido.textos(lang);
  const origen = (opc.origen || '').replace(/\/+$/, '');
  const modoAdmin = Boolean(opc.admin);
  const modoEdicion = Boolean(opc.admin && opc.editar);
  const tipoDe = function (clave) {
    const entrada = contenido.todo()[clave];
    return entrada ? entrada.tipo : 'texto';
  };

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
    modoAdmin: modoAdmin,
    modoEdicion: modoEdicion,
    rutaPagina: idiomas.ruta(clave, lang),
    // Los mismos enlaces de "versiones", pero llevando el modo edición de un
    // idioma a otro (el selector de la barra del editor).
    versionesEditor: modoEdicion ? versiones.map(function (v) {
      return Object.assign({}, v, { href: v.href + '?editar=1' });
    }) : versiones,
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
  if (modoEdicion) {
    ctx.t = envolverParaEdicion(t, tipoDe);
    ctx.panelOculto = panelCamposOcultos(clave, t, tipoDe);
  }
  ctx.cuerpo = env.render('paginas/' + clave + '.njk', ctx);
  let htmlCrudo = env.render('base.njk', ctx);
  // Antes de que medios.aplicar() sustituya las fotos ya cambiadas: ver el
  // comentario de anotarFotos() sobre por qué el orden importa aquí.
  if (modoEdicion) htmlCrudo = anotarFotos(htmlCrudo);
  // Las fotos que Ricky cambió en el panel se sustituyen aquí, en el HTML ya
  // hecho: las plantillas y el diseño no se tocan (ver lib/medios.js).
  let html = medios.aplicar(htmlCrudo);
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
