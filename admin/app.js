/* Panel Waterman. Sin dependencias. Los textos de la base se pintan siempre
   con textContent / .value / el editor (que reconstruye el HTML pieza a pieza),
   nunca con innerHTML: lo que venga de la base no debe poder ejecutarse aquí. */
(function () {
  'use strict';

  var IDIOMAS = [['es', 'Español', '🇪🇸'], ['de', 'Alemán', '🇩🇪'], ['en', 'Inglés', '🇬🇧']];
  var PAGINAS = [
    ['index', 'Inicio', '/'],
    ['ricky', 'Sobre Ricky', '/ricky.html'],
    ['destinos', 'Tours y Destinos', '/destinos.html'],
    ['tripulacion', 'La tripulación', '/tripulacion.html'],
    ['tienda', 'Tienda', '/tienda.html'],
    ['destino-caracas', 'Caracas', '/destino-caracas.html'],
    ['destino-choroni', 'Choroní', '/destino-choroni.html'],
    ['destino-margarita', 'Margarita', '/destino-margarita.html'],
    ['destino-coche', 'Isla de Coche', '/destino-coche.html'],
    ['destino-roques', 'Los Roques', '/destino-roques.html'],
    ['destino-canaima', 'Canaima', '/destino-canaima.html'],
    ['comun', 'Menú y pie de página', '/']
  ];
  var MAX_ABIERTOS = 120;

  var filas = [];
  var porClave = {};
  // Lo escrito y aún sin guardar: clave → { es:…, de:… }. Vive aquí, no en las
  // tarjetas, para que cambiar de página no pierda nada.
  var borradores = new Map();
  var estado = { pagina: 'index', texto: '', faltan: false, traducciones: false, autoTraducir: true, revisar: false };
  var fotosViejas = true;
  // ¿Hay traductor en el servidor? Lo dice GET /contenido.
  var traductor = { disponible: false, motivo: '' };
  // Textos que la máquina tradujo y Ricky aún no ha mirado: clave → ['de','en'].
  // Se guarda solo en este navegador (es una ayuda para no olvidarse, no un dato de la web).
  var revisar = {};
  var NOMBRE_IDIOMA = { es: 'español', de: 'alemán', en: 'inglés' };

  try { estado.traducciones = window.localStorage.getItem('wx_traducciones') === '1'; } catch (e) { /* sin almacenamiento: da igual */ }
  try { estado.autoTraducir = window.localStorage.getItem('wx_autotraducir') !== '0'; } catch (e) { /* da igual */ }
  try {
    var guardado = JSON.parse(window.localStorage.getItem('wx_revisar') || '{}');
    if (guardado && typeof guardado === 'object' && !Array.isArray(guardado)) revisar = guardado;
  } catch (e) { /* da igual */ }

  function guardarRevisar() {
    try { window.localStorage.setItem('wx_revisar', JSON.stringify(revisar)); } catch (e) { /* da igual */ }
  }
  function marcarRevisar(clave, idiomas) {
    var actual = revisar[clave] || [];
    idiomas.forEach(function (i) { if (actual.indexOf(i) === -1) actual.push(i); });
    if (actual.length) revisar[clave] = actual;
    guardarRevisar();
  }
  function quitarRevisar(clave, idiomas) {
    if (!revisar[clave]) return;
    revisar[clave] = revisar[clave].filter(function (i) { return idiomas.indexOf(i) === -1; });
    if (revisar[clave].length === 0) delete revisar[clave];
    guardarRevisar();
  }
  function listaIdiomas(idiomas) {
    var n = idiomas.map(function (i) { return NOMBRE_IDIOMA[i]; });
    return n.length > 1 ? n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1] : n.join('');
  }

  function $(id) { return document.getElementById(id); }
  function el(tag, clase, texto) {
    var e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  /* ------------------------------ red ------------------------------ */
  async function api(metodo, ruta, cuerpo, cabeceras) {
    var op = { method: metodo, headers: Object.assign({ 'X-Admin': '1' }, cabeceras || {}), credentials: 'same-origin' };
    if (typeof Blob !== 'undefined' && cuerpo instanceof Blob) {
      op.headers['Content-Type'] = cuerpo.type || 'application/octet-stream';
      op.body = cuerpo;
    } else if (cuerpo !== undefined) {
      op.headers['Content-Type'] = 'application/json';
      op.body = JSON.stringify(cuerpo);
    }
    var res;
    try {
      res = await fetch('/admin/api' + ruta, op);
    } catch (e) {
      throw new Error('No hay conexión con el servidor. Revisa tu internet y vuelve a probar.');
    }
    var datos = {};
    try { datos = await res.json(); } catch (e) { /* sin cuerpo */ }
    if (!res.ok) {
      var err = new Error(datos.error || 'Algo ha fallado (' + res.status + ').');
      err.status = res.status;
      err.codigo = datos.codigo;
      throw err;
    }
    return datos;
  }

  /* --------------------- nombres que se entienden --------------------- */
  // Las claves ("index.transition.p-2") son para el código; aquí se traducen a
  // lo que es ese texto para una persona.
  var NOMBRES = [
    [/^h1/, 'Título principal'], [/^h2/, 'Título de sección'], [/^h3/, 'Subtítulo'], [/^h4/, 'Subtítulo pequeño'],
    [/^p/, 'Párrafo'], [/^span/, 'Texto corto'], [/^div/, 'Texto'], [/^li/, 'Punto de lista'],
    [/^a-aria-label/, 'Descripción del enlace (para lectores de pantalla)'],
    [/^button-aria-label/, 'Descripción del botón (para lectores de pantalla)'],
    [/^a-title/, 'Texto al pasar el ratón por el enlace'],
    [/^a/, 'Botón o enlace'], [/^button/, 'Botón'], [/^summary/, 'Pregunta desplegable'],
    [/^strong/, 'Texto destacado'], [/^blockquote/, 'Cita'], [/^img-alt/, 'Descripción de la foto'],
    [/^descripcion-ficha/, 'Descripción de la empresa para buscadores (no se ve en la página)'],
    [/^etiqueta/, 'Nombre del selector de idioma (para lectores de pantalla)'],
    [/^sugerencia/, 'Aviso: esta página también está en otro idioma'], [/^cerrar/, 'Botón de cerrar el aviso'],
    [/^pregunta/, 'Pregunta frecuente'], [/^respuesta/, 'Respuesta a la pregunta frecuente'],
    [/^dato/, 'Datos clave: nombre del dato'], [/^valor/, 'Datos clave: texto del dato'],
    [/^titulo/, 'Título para Google'], [/^descripcion/, 'Descripción para Google'],
    [/^og_titulo/, 'Título al compartir en redes'], [/^og_desc/, 'Descripción al compartir en redes']
  ];
  // Los que empiezan igual: el orden de NOMBRES importa (a-aria-label antes que a).
  function nombreDe(f) {
    var partes = f.clave.split('.');
    var etiqueta = partes.slice(2).join('.') || partes[1] || f.clave;
    var m = /^(.*?)-(\d+)$/.exec(etiqueta);
    var base = m ? m[1] : etiqueta;
    var num = m ? m[2] : '';
    for (var i = 0; i < NOMBRES.length; i++) {
      if (NOMBRES[i][0].test(base)) return NOMBRES[i][1] + (num ? ' ' + num : '');
    }
    var t = base.replace(/[-_.]+/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1) + (num ? ' ' + num : '');
  }

  function paginaDe(f) { return f.clave.split('.')[0]; }
  function nombrePagina(c) {
    var p = PAGINAS.filter(function (x) { return x[0] === c; })[0];
    return p ? p[1] : c;
  }
  // Nombres de sección del código → lo que son para una persona.
  var SECCIONES = {
    'hero': 'Portada (lo primero que se ve)', 'hero tienda': 'Portada de la tienda',
    'transition': 'Frase de transición', 'gallery': 'Galería de fotos',
    'cta': 'Cierre: invitación a contactar', 'info grid': 'Información en cuadrícula',
    'deportes nauticos': 'Deportes náuticos', 'quote': 'Cita',
    'metadatos (seo)': 'Cómo sale en Google y al compartir',
    'nav': 'Menú de arriba', 'menu-movil': 'Menú en el móvil', 'footer': 'Pie de página',
    'base': 'Textos generales', 'general': 'Textos generales'
  };
  var PROPIOS = { ricky: 'Ricky', 'choroní': 'Choroní', choroni: 'Choroní', coche: 'Coche', margarita: 'Margarita',
    roques: 'Roques', waterman: 'Waterman', canaima: 'Canaima', 'venezuela': 'Venezuela', 'europa': 'Europa' };
  function propios(t) {
    return t.replace(/[\wáéíóúñ]+/gi, function (w) { return PROPIOS[w.toLowerCase()] || w; });
  }
  function nombreSeccion(f) {
    var partes = f.seccion.split(' · ');
    var s = partes.length > 1 ? partes.slice(1).join(' · ') : f.seccion;
    var clave = s.toLowerCase();
    if (SECCIONES[clave]) return SECCIONES[clave];
    var historia = /^ricky's story about (.+)$/i.exec(s);
    if (historia) return 'La historia de Ricky sobre ' + propios(historia[1].toLowerCase());
    // "RICKY BANNER" → "Ricky banner"; lo que ya viene en minúsculas no se toca.
    if (s === s.toUpperCase()) {
      s = propios(s.toLowerCase()).replace(/\bcta\b/g, 'CTA').replace(/\bseo\b/g, 'SEO');
      s = s.charAt(0).toUpperCase() + s.slice(1);
    }
    return s;
  }
  function falta(f, idioma) { return !f[idioma].trim(); }

  /* ------------------------------ vistas ------------------------------ */
  function mostrar(cual) {
    ['carga', 'login', 'panel'].forEach(function (v) { $('vista-' + v).hidden = v !== cual; });
  }

  function mostrarPestana(cual) {
    var textos = cual === 'textos';
    $('tab-textos').hidden = !textos;
    $('tab-fotos').hidden = cual !== 'fotos';
    $('tab-respaldo').hidden = cual !== 'respaldo';
    ['textos', 'fotos', 'respaldo'].forEach(function (nombre) {
      var b = $('pestana-' + nombre);
      var activa = nombre === cual;
      b.classList.toggle('activa', activa);
      b.setAttribute('aria-pressed', String(activa));
    });
    // La barra de "cambios sin guardar" solo tiene sentido con los textos.
    actualizarPendientes();
    if (cual === 'fotos' && fotosViejas) {
      fotosViejas = false;
      window.Fotos.cargar();
    }
    if (cual === 'respaldo') cargarRespaldo();
    try { window.history.replaceState(null, '', '#' + cual); } catch (e) { /* da igual */ }
    window.scrollTo(0, 0);
  }

  /* ------------------------------ respaldo ------------------------------ */
  // El código se guarda solo en memoria (nunca en localStorage ni en la dirección).
  var claveRespaldo = '';
  function cabecerasRespaldo() {
    var h = { 'X-Admin': '1' };
    if (claveRespaldo) h['X-Respaldo-Clave'] = claveRespaldo;
    return h;
  }
  // true = se puede seguir; false = falta el código (se avisa y se enfoca el campo).
  function hayCodigo(msg) {
    if ($('bloque-clave-respaldo').hidden) return true;
    claveRespaldo = $('clave-respaldo').value;
    if (claveRespaldo) return true;
    msg.textContent = 'Escribe primero el código del respaldo.';
    $('clave-respaldo').focus();
    return false;
  }
  function falloDeCodigo(e) {
    if (e.codigo === 'CLAVE') { claveRespaldo = ''; $('clave-respaldo').value = ''; $('clave-respaldo').focus(); }
  }
  function fechaLegible(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return '';
    return d.toLocaleString('es', { dateStyle: 'long', timeStyle: 'short' });
  }
  function pesoLegible(b) {
    if (!b) return '';
    return b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1).replace('.', ',') + ' MB';
  }
  async function cargarRespaldo() {
    var estadoEl = $('estado-respaldo');
    var aviso = $('aviso-respaldo');
    aviso.hidden = true;
    estadoEl.textContent = 'Mirando…';
    try {
      var r = await api('GET', '/respaldo');
      $('mantiene-respaldo').textContent = String(r.mantiene || 30);
      $('bloque-clave-respaldo').hidden = !r.pideClave;
      $('aviso-sin-clave').hidden = Boolean(r.pideClave);
      $('crear-respaldo').disabled = !r.activo || Boolean(r.problema && !r.sinAlmacen);
      if (!r.activo) {
        estadoEl.textContent = 'Las copias automáticas no están activas: ' + r.problema;
      } else if (r.problema) {
        estadoEl.textContent = 'Hay un problema con las copias automáticas.';
        aviso.hidden = false;
        aviso.textContent = r.problema;
      } else if (r.sinAlmacen || !r.cantidad) {
        estadoEl.textContent = 'Todavía no hay ninguna copia en la nube. La primera se hace sola en unas horas, o pulsa «Crear una copia ahora».';
      } else {
        var cuando = r.ultimo && fechaLegible(r.ultimo.fecha);
        estadoEl.textContent = 'Copias guardadas: ' + r.cantidad + '. La última' + (cuando ? ' es del ' + cuando : '') + (r.ultimo && r.ultimo.bytes ? ' (' + pesoLegible(r.ultimo.bytes) + ')' : '') + '.';
      }
      if (r.intento && r.intento.resultado === 'error') {
        aviso.hidden = false;
        aviso.textContent = 'El último intento de copia' + (fechaLegible(r.intento.fecha) ? ' (' + fechaLegible(r.intento.fecha) + ')' : '') + ' falló: ' + r.intento.detalle;
      }
    } catch (e) {
      estadoEl.textContent = '';
      aviso.hidden = false;
      aviso.textContent = e.message;
    }
  }
  // Se baja con fetch (no con un enlace directo) para poder mostrar el motivo si falla.
  async function descargarRespaldo(ev) {
    ev.preventDefault();
    var b = $('descargar-respaldo'), msg = $('resultado-descarga');
    if (b.getAttribute('aria-busy') === 'true') return;
    if (!hayCodigo(msg)) return;
    b.setAttribute('aria-busy', 'true');
    msg.textContent = 'Preparando la copia… (puede tardar unos segundos)';
    try {
      var res;
      try { res = await fetch('/admin/api/respaldo/descargar', { credentials: 'same-origin', headers: cabecerasRespaldo() }); }
      catch (e) { throw new Error('No hay conexión con el servidor. Revisa tu internet y vuelve a probar.'); }
      if (!res.ok) {
        var d = {};
        try { d = await res.json(); } catch (e) { /* sin cuerpo */ }
        var e2 = new Error(d.error || 'Algo ha fallado (' + res.status + ').');
        e2.codigo = d.codigo;
        throw e2;
      }
      var nombre = (/filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '') || [])[1] || 'respaldo-waterman.zip';
      var blob = await res.blob();
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = nombre;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      msg.textContent = 'Listo ✓ Se ha descargado ' + nombre + ' (' + pesoLegible(blob.size) + '). Guárdalo en un lugar seguro.';
    } catch (e) {
      falloDeCodigo(e);
      msg.textContent = 'No se pudo: ' + e.message;
    } finally {
      b.removeAttribute('aria-busy');
    }
  }
  async function crearRespaldo() {
    var b = $('crear-respaldo'), msg = $('resultado-respaldo');
    if (!hayCodigo(msg)) return;
    b.disabled = true;
    msg.textContent = 'Creando la copia… (puede tardar unos segundos)';
    try {
      var d = await api('POST', '/respaldo/crear', {}, cabecerasRespaldo());
      var r = d.resultado;
      msg.textContent = r.estado === 'creado'
        ? 'Copia creada ✓ (' + r.conteo.contenido + ' textos, ' + r.conteo.fotos + ' fotos, ' + pesoLegible(r.bytes) + ').'
        : 'No hacía falta: no ha cambiado nada desde la última copia.';
      if (r.avisos && r.avisos.length) msg.textContent += ' Ojo: ' + r.avisos[0];
      cargarRespaldo();
    } catch (e) {
      falloDeCodigo(e);
      msg.textContent = 'No se pudo: ' + e.message;
    } finally {
      b.disabled = false;
    }
  }

  function actualizarPendientes() {
    var n = borradores.size;
    var visible = n > 0 && !$('tab-textos').hidden;
    $('barra-pendientes').hidden = !visible;
    if (n > 0) $('texto-pendientes').textContent = n === 1 ? '● 1 texto con cambios sin guardar' : '● ' + n + ' textos con cambios sin guardar';
  }

  /* ------------------ la barra lateral de páginas ------------------ */
  function resumenPagina(clave) {
    var propias = filas.filter(function (f) { return paginaDe(f) === clave; });
    var sinDe = propias.filter(function (f) { return falta(f, 'de'); }).length;
    var sinEn = propias.filter(function (f) { return falta(f, 'en'); }).length;
    var total = propias.length * 2;
    return { n: propias.length, faltan: sinDe + sinEn, sinDe: sinDe, sinEn: sinEn, hecho: total ? 1 - (sinDe + sinEn) / total : 1 };
  }

  function pintarPaginas() {
    var cont = $('lista-paginas');
    cont.replaceChildren();
    PAGINAS.forEach(function (p) {
      var r = resumenPagina(p[0]);
      if (r.n === 0) return;
      var activa = !estado.texto && estado.pagina === p[0];
      var b = el('button', 'pagina' + (activa ? ' activa' : ''));
      b.type = 'button';
      b.setAttribute('aria-current', activa ? 'page' : 'false');
      b.appendChild(el('span', 'pagina-nombre', p[1]));
      b.appendChild(el('span', 'pagina-n', r.n + ' textos'));
      var barra = el('span', 'progreso');
      barra.setAttribute('aria-hidden', 'true');
      var relleno = el('i');
      relleno.style.width = Math.round(r.hecho * 100) + '%';
      barra.appendChild(relleno);
      b.appendChild(barra);
      b.appendChild(el('span', 'pagina-trad', r.faltan === 0 ? 'Todo traducido ✓' : 'Faltan ' + r.faltan + ' traducciones'));
      b.addEventListener('click', function () {
        estado.pagina = p[0];
        estado.texto = '';
        $('filtro-texto').value = '';
        refrescar();
        window.scrollTo(0, 0);
      });
      cont.appendChild(b);
    });
  }

  function filtradas() {
    var q = estado.texto.trim().toLowerCase();
    return filas.filter(function (f) {
      if (estado.revisar && !revisar[f.clave]) return false;
      if (!q && !estado.revisar && paginaDe(f) !== estado.pagina) return false;
      if (estado.faltan && !falta(f, 'de') && !falta(f, 'en')) return false;
      if (q && (f.clave + ' ' + nombreDe(f) + ' ' + f.es + ' ' + f.de + ' ' + f.en).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }

  /* ------------------------------ guardar ------------------------------ */
  // Mensaje de por qué no se puede guardar, o '' si todo bien.
  function problema(cambios) {
    if (Object.prototype.hasOwnProperty.call(cambios, 'es') && !cambios.es.replace(/<[^>]*>/g, '').trim() && !/<i /.test(cambios.es)) {
      return 'El español no puede quedar vacío: es el texto que se muestra si falta una traducción.';
    }
    return '';
  }

  async function guardarClave(f, cambios) {
    var cuerpo = Object.assign({}, cambios);
    if (estado.autoTraducir && traductor.disponible) cuerpo.traducir = true;
    var r = await api('PUT', '/contenido/' + encodeURIComponent(f.clave), cuerpo);
    Object.keys(r.valores).forEach(function (i) { f[i] = r.valores[i]; });
    borradores.delete(f.clave);
    if (/\.img-alt/.test(f.clave)) fotosViejas = true;
    // Lo que se escribió a mano deja de estar "por revisar"; lo que tradujo la máquina, empieza a estarlo.
    var t = r.traduccion || {};
    var hechos = t.idiomas || [];
    quitarRevisar(f.clave, Object.keys(cambios).filter(function (i) { return hechos.indexOf(i) === -1; }));
    if (hechos.length) marcarRevisar(f.clave, hechos);
    return r;
  }

  // Qué decirle a Ricky tras guardar, según lo que pasó con la traducción.
  function mensajeGuardado(r) {
    var t = r.traduccion || {};
    var base = r.ajustado ? 'Guardado. Se quitó formato que no está permitido: revisa cómo quedó.' : 'Guardado ✓ Ya se ve en la web.';
    var clase = 'estado ok';
    var texto = base;
    if (t.estado === 'hecha') {
      texto = 'Guardado ✓ Traducido automáticamente a ' + listaIdiomas(t.idiomas) + '. Léelo cuando puedas: es una traducción de máquina.';
    } else if (t.estado === 'parcial') {
      var malos = Object.keys(t.fallos || {});
      texto = 'Guardado ✓ Traducido a ' + listaIdiomas(t.idiomas) + '. Pero ' + listaIdiomas(malos) + ' no se pudo (' + t.fallos[malos[0]] + ') y queda como estaba.';
      clase = 'estado aviso';
    } else if (t.estado === 'fallo' || t.estado === 'sin-traductor' || t.estado === 'limite') {
      texto = 'Guardado en ' + NOMBRE_IDIOMA[t.origen] + ', pero NO se tradujo: ' + t.motivo + ' Los otros idiomas quedan como estaban.';
      clase = 'estado aviso';
    }
    if (r.ajustado && t.estado !== 'fallo') texto += ' (Se quitó formato no permitido: revisa cómo quedó.)';
    return { texto: texto, clase: clase };
  }

  /* ------------------------------ una tarjeta ------------------------------ */
  function crearTarjeta(f, conPagina) {
    var caja = el('article', 'texto');
    var nombre = nombreDe(f);
    var borrador = borradores.get(f.clave) || {};

    var cab = el('header', 'texto-cab');
    cab.appendChild(el('h3', 'texto-nombre', nombre));
    if (conPagina) cab.appendChild(el('span', 'chip-pagina', nombrePagina(paginaDe(f))));
    var chips = el('span', 'chips-idioma');
    cab.appendChild(chips);
    caja.appendChild(cab);

    var abiertos = { es: true, de: estado.traducciones, en: estado.traducciones };
    (revisar[f.clave] || []).forEach(function (i) { abiertos[i] = true; });
    var editores = {};
    var envolturas = {};

    function esMio(n) {
      return Boolean(n && n.classList && n.classList.contains('editor-formato') && caja.contains(n));
    }
    if (f.html) caja.appendChild(window.Editor.barra(esMio));

    var rejilla = el('div', 'idiomas');
    IDIOMAS.forEach(function (par) {
      var idioma = par[0];
      var w = el('div', 'idioma idioma-' + idioma);
      var et = el('div', 'idioma-etiqueta');
      et.appendChild(el('span', 'bandera', par[2]));
      et.appendChild(el('span', '', par[1]));
      w.appendChild(et);

      var ed = window.Editor.crear({
        html: f.html, valor: f[idioma], lang: idioma,
        etiqueta: nombre + ' (' + par[1] + ')', alCambiar: marcar
      });
      if (borrador[idioma] !== undefined) ed.poner(borrador[idioma]);
      if (idioma !== 'es') ed.nodo.dataset.vacio = 'Sin traducir. Mientras tanto, la web muestra el español.';
      w.appendChild(ed.nodo);

      rejilla.appendChild(w);
      editores[idioma] = ed;
      envolturas[idioma] = w;
    });
    caja.appendChild(rejilla);

    var pie = el('footer', 'texto-pie');
    var boton = el('button', 'boton', 'Guardar');
    boton.type = 'button';
    boton.disabled = true;
    var msg = el('span', 'estado');
    msg.setAttribute('aria-live', 'polite');
    pie.appendChild(boton);
    pie.appendChild(msg);
    var deshacer = el('button', 'boton boton-borde', 'Deshacer la traducción');
    deshacer.type = 'button';
    deshacer.hidden = true;
    deshacer.title = 'Vuelve a poner los otros idiomas como estaban antes de esta traducción automática';
    pie.appendChild(deshacer);
    var anterior = null;
    var clave = el('code', 'clave-tecnica', f.clave);
    clave.title = 'Nombre interno de este texto (por si hace falta pasárselo a quien programa la web)';
    pie.appendChild(clave);
    caja.appendChild(pie);

    function pintarEstructura() {
      IDIOMAS.forEach(function (par) { envolturas[par[0]].hidden = !abiertos[par[0]]; });
      chips.replaceChildren();
      [['de', 'Alemán'], ['en', 'Inglés']].forEach(function (par) {
        var idioma = par[0];
        var sin = falta(f, idioma) && editores[idioma].vacio();
        var b = el('button', 'chip-idioma' + (sin ? ' falta' : ' hecho'),
          sin ? 'Falta ' + par[1].toLowerCase() : par[1] + ' ✓');
        b.type = 'button';
        b.setAttribute('aria-expanded', String(abiertos[idioma]));
        b.title = abiertos[idioma] ? 'Ocultar este idioma' : (sin ? 'Escribir la traducción' : 'Ver o editar este idioma');
        b.addEventListener('click', function () {
          abiertos[idioma] = !abiertos[idioma];
          pintarEstructura();
          ajustarTodo();
          if (abiertos[idioma]) editores[idioma].enfocar();
        });
        chips.appendChild(b);
      });
      if (revisar[f.clave]) {
        var rev = el('button', 'chip-idioma revisar', 'Traducido por máquina · marcar como revisado');
        rev.type = 'button';
        rev.title = 'Lo tradujo el programa (' + listaIdiomas(revisar[f.clave]) + '). Léelo y, si está bien, pulsa para quitar este aviso.';
        rev.addEventListener('click', function () {
          delete revisar[f.clave];
          guardarRevisar();
          pintarEstructura();
          pintarHerramientas();
          if (estado.revisar) pintarLista();
        });
        chips.appendChild(rev);
      }
      // Un idioma con cambios sin guardar nunca se oculta.
      caja.classList.toggle('con-traducciones', abiertos.de || abiertos.en);
    }

    function ajustarTodo() {
      IDIOMAS.forEach(function (p) { if (editores[p[0]].ajustar) editores[p[0]].ajustar(); });
    }

    function cambios() {
      var c = {};
      IDIOMAS.forEach(function (par) {
        if (editores[par[0]].cambiado()) c[par[0]] = editores[par[0]].valor();
      });
      return c;
    }

    function marcar() {
      var c = cambios();
      var hay = Object.keys(c).length > 0;
      boton.disabled = !hay;
      caja.classList.toggle('sucio', hay);
      if (hay) deshacer.hidden = true;
      if (hay) {
        borradores.set(f.clave, c);
        msg.textContent = 'Sin guardar';
        msg.className = 'estado pendiente';
      } else {
        borradores.delete(f.clave);
        msg.textContent = '';
        msg.className = 'estado';
      }
      actualizarPendientes();
    }

    // Si ya había un borrador, se abre el idioma donde estaba escrito.
    Object.keys(borrador).forEach(function (i) { abiertos[i] = true; });
    pintarEstructura();
    if (Object.keys(borrador).length) marcar();

    boton.addEventListener('click', async function () {
      var c = cambios();
      var p = problema(c);
      if (p) { msg.textContent = p; msg.className = 'estado mal'; return; }
      boton.disabled = true;
      msg.textContent = 'Guardando…';
      msg.className = 'estado';
      try {
        var r = await guardarClave(f, c);
        Object.keys(r.valores).forEach(function (i) {
          editores[i].poner(r.valores[i]);
          editores[i].reiniciarBase();
        });
        caja.classList.remove('sucio');
        var m = mensajeGuardado(r);
        anterior = r.traduccion && (r.traduccion.idiomas || []).length ? r.traduccion.anterior : null;
        deshacer.hidden = !anterior;
        // Con el filtro "por revisar" activo, abrir los idiomas traducidos.
        (r.traduccion && r.traduccion.idiomas || []).forEach(function (i) { abiertos[i] = true; });
        pintarEstructura();
        ajustarTodo();
        msg.textContent = m.texto;
        msg.className = m.clase;
        actualizarPendientes();
        pintarPaginas();
        pintarResumen(filtradas().length);
        pintarHerramientas();
      } catch (e) {
        boton.disabled = false;
        msg.className = 'estado mal';
        msg.textContent = e.status === 401
          ? 'La sesión caducó. Copia tu texto, recarga la página y vuelve a entrar.'
          : e.message;
      }
    });

    deshacer.addEventListener('click', async function () {
      if (!anterior) return;
      var idiomas = Object.keys(anterior);
      deshacer.disabled = true;
      msg.textContent = 'Deshaciendo…';
      msg.className = 'estado';
      try {
        // Se guarda con la traducción apagada: es una vuelta atrás, no un texto nuevo.
        var r = await api('PUT', '/contenido/' + encodeURIComponent(f.clave), Object.assign({}, anterior));
        Object.keys(r.valores).forEach(function (i) {
          f[i] = r.valores[i];
          editores[i].poner(r.valores[i]);
          editores[i].reiniciarBase();
        });
        quitarRevisar(f.clave, idiomas);
        anterior = null;
        deshacer.hidden = true;
        pintarEstructura();
        ajustarTodo();
        msg.textContent = 'Traducción deshecha: ' + listaIdiomas(idiomas) + ' vuelve a como estaba.';
        msg.className = 'estado ok';
        pintarPaginas();
        pintarResumen(filtradas().length);
        pintarHerramientas();
      } catch (e) {
        msg.textContent = e.message;
        msg.className = 'estado mal';
      } finally {
        deshacer.disabled = false;
      }
    });

    caja.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!boton.disabled) boton.click();
      }
    });

    caja._ajustar = ajustarTodo;
    return caja;
  }

  /* ------------------------------ la lista ------------------------------ */
  function pintarResumen(visibles) {
    var q = estado.texto.trim();
    if (estado.revisar) {
      $('titulo-pagina').textContent = 'Traducciones por revisar';
      $('ver-pagina').hidden = true;
      $('ver-pagina-editor').hidden = true;
      $('ayuda-pagina').hidden = true;
      $('resumen').textContent = visibles
        ? visibles + (visibles === 1 ? ' texto traducido' : ' textos traducidos') + ' por la máquina en toda la web. Léelos y, cuando estén bien, pulsa «marcar como revisado» en cada uno.'
        : 'No hay nada por revisar. ✓';
      return;
    }
    if (q) {
      $('titulo-pagina').textContent = 'Resultados de la búsqueda';
      $('ver-pagina').hidden = true;
      $('ver-pagina-editor').hidden = true;
      $('ayuda-pagina').hidden = true;
      $('resumen').textContent = visibles + (visibles === 1 ? ' texto encontrado' : ' textos encontrados') + ' para «' + q + '» en toda la web.';
      return;
    }
    var p = PAGINAS.filter(function (x) { return x[0] === estado.pagina; })[0];
    $('titulo-pagina').textContent = p[1];
    $('ver-pagina').hidden = false;
    $('ver-pagina').href = p[2];
    // Misma página, pero con el editor visual activo (resalta cada texto
    // para cambiarlo ahí mismo): ?editar=1. p[2] nunca trae ya un "?".
    $('ver-pagina-editor').hidden = false;
    $('ver-pagina-editor').href = p[2] + (p[2].indexOf('?') === -1 ? '?editar=1' : '&editar=1');
    $('ayuda-pagina').hidden = false;
    var r = resumenPagina(estado.pagina);
    $('resumen').textContent = (estado.faltan ? 'Mostrando ' + visibles + ' de ' + r.n + ' textos. ' : r.n + ' textos en esta página. ') +
      (r.faltan === 0
        ? 'Todo está traducido.'
        : 'Sin traducir: ' + r.sinDe + ' al alemán y ' + r.sinEn + ' al inglés. Mientras falte una traducción, la web muestra el español.');
  }

  function pintarLista() {
    var lista = $('lista');
    lista.replaceChildren();
    var visibles = filtradas();
    pintarResumen(visibles.length);

    if (visibles.length === 0) {
      lista.appendChild(el('p', 'suave vacio', estado.texto
        ? 'No encontré ningún texto con esas palabras. Prueba con otra.'
        : 'No hay textos que enseñar con ese filtro.'));
      return;
    }

    var conPagina = Boolean(estado.texto.trim()) || estado.revisar;
    var grupos = new Map();
    visibles.forEach(function (f) {
      var k = (conPagina ? paginaDe(f) + '|' : '') + f.seccion;
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(f);
    });

    // Con búsqueda o filtro las secciones salen abiertas; en la vista normal,
    // solo la primera (hay hasta ~170 textos por página).
    var abrirTodo = Boolean(estado.texto.trim() || estado.faltan || estado.revisar);
    var pintados = 0;
    var primera = true;

    grupos.forEach(function (items) {
      var d = el('details', 'seccion');
      var s = el('summary', '');
      var titulo = (conPagina ? nombrePagina(paginaDe(items[0])) + ' · ' : '') + nombreSeccion(items[0]);
      s.appendChild(el('span', 'seccion-nombre', titulo));
      s.appendChild(el('span', 'cuenta', items.length + (items.length === 1 ? ' texto' : ' textos')));
      d.appendChild(s);

      var cuerpo = el('div', 'seccion-cuerpo');
      var lleno = false;
      function llenar() {
        if (lleno) return;
        lleno = true;
        items.forEach(function (f) { cuerpo.appendChild(crearTarjeta(f, conPagina)); });
        Array.prototype.forEach.call(cuerpo.children, function (c) { if (c._ajustar) c._ajustar(); });
      }
      d.appendChild(cuerpo);
      d.addEventListener('toggle', function () { if (d.open) llenar(); });

      // Una sección con borradores se abre siempre: lo escrito no se esconde.
      var conBorrador = items.some(function (f) { return borradores.has(f.clave); });
      if ((abrirTodo && pintados < MAX_ABIERTOS) || (primera && !abrirTodo) || conBorrador) {
        d.open = true;
        pintados += items.length;
      }
      primera = false;
      lista.appendChild(d);
    });
  }

  function refrescar() {
    pintarPaginas();
    pintarLista();
    pintarHerramientas();
  }

  /* ------------------------------ traducción automática ------------------------------ */
  function pintarHerramientas() {
    var sw = $('auto-traducir');
    sw.disabled = !traductor.disponible;
    sw.checked = traductor.disponible && estado.autoTraducir;
    var aviso = $('aviso-traductor');
    aviso.hidden = traductor.disponible;
    aviso.textContent = traductor.disponible ? '' : 'La traducción automática está apagada. ' + (traductor.motivo || '') + ' Mientras tanto, cada idioma se guarda tal como lo escribas.';

    var sinTraducir = filas.filter(function (f) { return !falta(f, 'es') && (falta(f, 'de') || falta(f, 'en')); }).length;
    var b = $('traducir-faltantes');
    b.hidden = !(traductor.disponible && sinTraducir > 0);
    if (!b.disabled) b.textContent = 'Traducir lo que falta (' + sinTraducir + ')';

    var nRev = Object.keys(revisar).filter(function (c) { return porClave[c]; }).length;
    $('texto-filtro-revisar').textContent = 'Solo traducciones por revisar' + (nRev ? ' (' + nRev + ')' : '');
  }

  async function traducirFaltantes() {
    var b = $('traducir-faltantes');
    var s = $('estado-faltantes');
    b.disabled = true;
    var total = 0, omitir = [], motivos = [], parar = '';
    try {
      for (var vuelta = 0; vuelta < 300; vuelta++) {
        b.textContent = 'Traduciendo… (' + total + ' hechos)';
        s.textContent = 'Traduciendo los textos que faltan. No cierres esta página.';
        var r = await api('POST', '/traducir-faltantes', { limite: 5, omitir: omitir });
        r.hechas.forEach(function (h) {
          var f = porClave[h.clave];
          if (f) Object.keys(h.valores).forEach(function (i) { f[i] = h.valores[i]; });
          marcarRevisar(h.clave, Object.keys(h.valores));
          total++;
        });
        r.fallos.forEach(function (x) { omitir.push(x.clave); motivos.push(x.motivo); });
        if (r.quedan === 0 || (r.hechas.length === 0 && r.fallos.length === 0)) break;
      }
    } catch (e) {
      parar = e.status === 401 ? 'La sesión caducó. Recarga la página y vuelve a entrar.' : e.message;
    }
    b.disabled = false;
    refrescar();
    var texto = total ? 'Se tradujeron ' + total + (total === 1 ? ' texto' : ' textos') + '. Quedan marcados «por revisar».' : 'No se tradujo ningún texto.';
    if (omitir.length) texto += ' ' + omitir.length + (omitir.length === 1 ? ' texto no se pudo traducir' : ' textos no se pudieron traducir') + ' (' + motivos[0] + ').';
    if (parar) texto += ' Se detuvo: ' + parar;
    s.textContent = texto;
  }

  function irATexto(clave) {
    estado.texto = clave;
    estado.faltan = false;
    $('filtro-faltan').checked = false;
    $('filtro-texto').value = clave;
    mostrarPestana('textos');
    refrescar();
  }

  /* ------------------------------ guardar todo ------------------------------ */
  async function guardarTodo() {
    var lote = Array.from(borradores.entries());
    if (lote.length === 0) return;
    var boton = $('guardar-todo');
    boton.disabled = true;
    var fallos = [];
    var sinTraduccion = [];
    var traducidos = 0;
    for (var i = 0; i < lote.length; i++) {
      $('texto-pendientes').textContent = 'Guardando ' + (i + 1) + ' de ' + lote.length + '…';
      var f = porClave[lote[i][0]];
      var p = problema(lote[i][1]);
      if (!f || p) { fallos.push(nombreDe(f || { clave: lote[i][0] }) + ': ' + (p || 'ya no existe')); continue; }
      try {
        var r = await guardarClave(f, lote[i][1]);
        var t = r.traduccion || {};
        if (t.estado === 'hecha') traducidos++;
        else if (t.estado === 'parcial' || t.estado === 'fallo' || t.estado === 'sin-traductor' || t.estado === 'limite') {
          sinTraduccion.push(nombreDe(f) + ': ' + (t.motivo || Object.keys(t.fallos || {}).map(function (d) { return NOMBRE_IDIOMA[d] + ' (' + t.fallos[d] + ')'; }).join('; ')));
        }
      } catch (e) {
        fallos.push(nombreDe(f) + ': ' + e.message);
        if (e.status === 401) break;
      }
    }
    boton.disabled = false;
    refrescar();
    actualizarPendientes();
    if (fallos.length) {
      window.alert('No se pudo guardar todo:\n\n' + fallos.join('\n') + '\n\nLo que no se guardó sigue escrito en su sitio.');
    } else {
      var tp = $('texto-pendientes');
      $('barra-pendientes').hidden = false;
      tp.textContent = '✓ Todo guardado. Ya se ve en la web.' + (traducidos ? ' Traducidos automáticamente: ' + traducidos + '.' : '');
      setTimeout(actualizarPendientes, 2500);
      if (sinTraduccion.length) {
        window.alert('Se guardó todo, pero esto NO se pudo traducir (los otros idiomas quedan como estaban):\n\n' + sinTraduccion.slice(0, 12).join('\n') + (sinTraduccion.length > 12 ? '\n… y ' + (sinTraduccion.length - 12) + ' más' : ''));
      }
    }
  }

  /* ------------------------------ filtros ------------------------------ */
  function prepararFiltros() {
    var t;
    $('filtro-texto').addEventListener('input', function (e) {
      clearTimeout(t);
      var v = e.target.value;
      t = setTimeout(function () { estado.texto = v; refrescar(); }, 250);
    });
    $('filtro-faltan').addEventListener('change', function (e) {
      estado.faltan = e.target.checked;
      pintarLista();
    });
    $('ver-traducciones').checked = estado.traducciones;
    $('ver-traducciones').addEventListener('change', function (e) {
      estado.traducciones = e.target.checked;
      try { window.localStorage.setItem('wx_traducciones', estado.traducciones ? '1' : '0'); } catch (x) { /* da igual */ }
      pintarLista();
    });
    $('auto-traducir').addEventListener('change', function (e) {
      estado.autoTraducir = e.target.checked;
      try { window.localStorage.setItem('wx_autotraducir', estado.autoTraducir ? '1' : '0'); } catch (x) { /* da igual */ }
    });
    $('filtro-revisar').addEventListener('change', function (e) {
      estado.revisar = e.target.checked;
      refrescar();
      window.scrollTo(0, 0);
    });
    $('traducir-faltantes').addEventListener('click', traducirFaltantes);
    $('guardar-todo').addEventListener('click', guardarTodo);
    $('pestana-textos').addEventListener('click', function () { mostrarPestana('textos'); });
    $('pestana-fotos').addEventListener('click', function () { mostrarPestana('fotos'); });
    $('pestana-respaldo').addEventListener('click', function () { mostrarPestana('respaldo'); });
    $('crear-respaldo').addEventListener('click', crearRespaldo);
    $('descargar-respaldo').addEventListener('click', descargarRespaldo);
    $('ver-clave').addEventListener('click', function () {
      var c = $('form-login').password;
      var ver = c.type === 'password';
      c.type = ver ? 'text' : 'password';
      this.textContent = ver ? 'Ocultar' : 'Mostrar';
      this.setAttribute('aria-pressed', String(ver));
    });
  }

  /* ------------------------------ arranque ------------------------------ */
  async function cargarPanel() {
    mostrar('carga');
    try {
      var datos = await api('GET', '/contenido');
      filas = datos.filas;
      traductor = datos.traductor || { disponible: false, motivo: '' };
      porClave = {};
      filas.forEach(function (f) { porClave[f.clave] = f; });
      $('usuario').textContent = datos.email;
      $('aviso-panel').hidden = true;
      borradores.clear();
      actualizarPendientes();
      mostrar('panel');
      refrescar();
      mostrarPestana({ '#fotos': 'fotos', '#respaldo': 'respaldo' }[window.location.hash] || 'textos');
    } catch (e) {
      if (e.status === 401) return mostrar('login');
      mostrar('panel');
      filas = [];
      $('lista').replaceChildren();
      $('lista-paginas').replaceChildren();
      $('resumen').textContent = '';
      $('aviso-panel').hidden = false;
      $('aviso-panel').textContent = e.message;
    }
  }

  $('form-login').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var f = ev.target;
    var boton = f.querySelector('button[type=submit]');
    $('error-login').textContent = '';
    boton.disabled = true;
    boton.textContent = 'Entrando…';
    try {
      await api('POST', '/login', { email: f.email.value, password: f.password.value });
      f.password.value = '';
      // Al editor visual (la portada, resaltada para editar), no a esta
      // misma vista: es /admin quien decide la puerta de entrada por
      // defecto (ver lib/admin.js), así solo hay un lugar que cambiar.
      location.href = '/admin';
      return;
    } catch (e) {
      $('error-login').textContent = e.message;
    } finally {
      boton.disabled = false;
      boton.textContent = 'Entrar';
    }
  });

  $('salir').addEventListener('click', async function () {
    if (borradores.size > 0 && !window.confirm('Tienes textos sin guardar. Si sales, se pierden. ¿Salir de todos modos?')) return;
    try { await api('POST', '/logout', {}); } catch (e) { /* da igual: se vuelve al login */ }
    filas = [];
    borradores.clear();
    claveRespaldo = '';
    $('clave-respaldo').value = '';
    $('lista').replaceChildren();
    mostrar('login');
  });

  window.addEventListener('beforeunload', function (e) {
    if (borradores.size > 0) { e.preventDefault(); e.returnValue = ''; }
  });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      // Fuera de una tarjeta, Ctrl+S guarda todo en vez de abrir "Guardar página".
      var dentro = document.activeElement && document.activeElement.closest && document.activeElement.closest('.texto');
      if (!dentro && !$('tab-textos').hidden) { e.preventDefault(); guardarTodo(); }
    }
  });

  prepararFiltros();
  window.Fotos.iniciar({ api: api, el: el, $: $, irATexto: irATexto });
  api('GET', '/sesion').then(
    function (d) { if (d.ok) cargarPanel(); else mostrar('login'); },
    function () { mostrar('login'); }
  );
})();
