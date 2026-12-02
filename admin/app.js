/* Panel Waterman. Sin dependencias. Los textos de la base se pintan siempre
   con textContent / .value, nunca con innerHTML: lo que venga de la base no
   debe poder ejecutarse en esta página. */
(function () {
  'use strict';

  var IDIOMAS = [['es', 'Español (base)'], ['de', 'Deutsch'], ['en', 'English']];
  var PAGINAS = [
    ['index', 'Inicio', '/'],
    ['ricky', 'Sobre Ricky', '/ricky.html'],
    ['tripulacion', 'Tripulación', '/tripulacion.html'],
    ['tienda', 'Tienda', '/tienda.html'],
    ['destino-choroni', 'Choroní', '/destino-choroni.html'],
    ['destino-margarita', 'Margarita', '/destino-margarita.html'],
    ['destino-coche', 'Isla de Coche', '/destino-coche.html'],
    ['destino-roques', 'Los Roques', '/destino-roques.html'],
    ['comun', 'Menú y pie (en todas las páginas)', '/']
  ];
  var MAX_RENDER = 150;

  var filas = [];
  var sucias = new Set();

  function $(id) { return document.getElementById(id); }
  function el(tag, clase, texto) {
    var e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  /* ------------------------------ red ------------------------------ */
  async function api(metodo, ruta, cuerpo) {
    var op = { method: metodo, headers: { 'X-Admin': '1' }, credentials: 'same-origin' };
    if (cuerpo !== undefined) {
      op.headers['Content-Type'] = 'application/json';
      op.body = JSON.stringify(cuerpo);
    }
    var res;
    try {
      res = await fetch('/admin/api' + ruta, op);
    } catch (e) {
      throw new Error('No hay conexión con el servidor.');
    }
    var datos = {};
    try { datos = await res.json(); } catch (e) { /* sin cuerpo */ }
    if (!res.ok) {
      var err = new Error(datos.error || 'Error ' + res.status);
      err.status = res.status;
      throw err;
    }
    return datos;
  }

  /* ------------------------------ vistas ------------------------------ */
  function mostrar(cual) {
    ['carga', 'login', 'panel'].forEach(function (v) { $('vista-' + v).hidden = v !== cual; });
  }

  function paginaDe(f) { return f.clave.split('.')[0]; }
  function etiquetaSeccion(f) {
    var partes = f.seccion.split(' · ');
    return partes.length > 1 ? partes.slice(1).join(' · ') : f.seccion;
  }
  function faltaIdioma(f, idioma) { return !f[idioma].trim(); }

  function actualizarPendientes() {
    var n = sucias.size;
    $('barra-pendientes').hidden = n === 0;
    $('texto-pendientes').textContent = n === 1 ? '1 texto con cambios sin guardar' : n + ' textos con cambios sin guardar';
  }

  function actualizarResumen(visibles) {
    var sinDe = filas.filter(function (f) { return faltaIdioma(f, 'de'); }).length;
    var sinEn = filas.filter(function (f) { return faltaIdioma(f, 'en'); }).length;
    $('resumen').textContent = 'Mostrando ' + visibles + ' de ' + filas.length + ' textos · Sin traducir: ' +
      sinDe + ' al alemán, ' + sinEn + ' al inglés. Mientras falte una traducción, la web muestra el español.';
  }

  function filtradas() {
    var pagina = $('filtro-pagina').value;
    var q = $('filtro-texto').value.trim().toLowerCase();
    var soloFaltan = $('filtro-faltan').checked;
    return filas.filter(function (f) {
      if (pagina && paginaDe(f) !== pagina) return false;
      if (soloFaltan && !faltaIdioma(f, 'de') && !faltaIdioma(f, 'en')) return false;
      if (q && (f.clave + ' ' + f.es + ' ' + f.de + ' ' + f.en).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }

  /* ------------------------------ una fila ------------------------------ */
  function ajustarAltura(t) {
    t.style.height = 'auto';
    t.style.height = Math.max(64, t.scrollHeight + 2) + 'px';
  }

  function crearFila(f) {
    var caja = el('article', 'texto');
    var cab = el('div', 'texto-cabecera');
    cab.appendChild(el('code', '', f.clave));
    if (f.html) cab.appendChild(el('span', 'etiqueta', 'Admite formato'));
    var chips = el('span', '');
    cab.appendChild(chips);
    var pag = PAGINAS.filter(function (p) { return p[0] === paginaDe(f); })[0];
    if (pag) {
      var enlace = el('a', '', 'Ver en la web ↗');
      enlace.href = pag[2];
      enlace.target = '_blank';
      enlace.rel = 'noopener';
      cab.appendChild(enlace);
    }
    caja.appendChild(cab);

    var rejilla = el('div', 'idiomas');
    var campos = {};
    IDIOMAS.forEach(function (par) {
      var idioma = par[0];
      var l = el('label', '', par[1]);
      var t = document.createElement('textarea');
      t.value = f[idioma];
      t.spellcheck = true;
      t.lang = idioma;
      t.maxLength = 4000;
      if (idioma !== 'es') t.placeholder = 'Sin traducir: la web muestra el español';
      l.appendChild(t);
      rejilla.appendChild(l);
      campos[idioma] = t;
    });
    caja.appendChild(rejilla);
    if (f.html) {
      caja.appendChild(el('p', 'nota-html',
        'Formato permitido: <strong>negrita</strong>, <em>cursiva</em>, <br> (salto de línea) y enlaces <a href="…">. Lo demás se elimina al guardar.'));
    }

    var acciones = el('div', 'acciones');
    var boton = el('button', 'boton', 'Guardar');
    boton.type = 'button';
    boton.disabled = true;
    var estado = el('span', 'estado');
    estado.setAttribute('aria-live', 'polite');
    acciones.appendChild(boton);
    acciones.appendChild(estado);
    caja.appendChild(acciones);

    function pintarChips() {
      chips.replaceChildren();
      ['de', 'en'].forEach(function (i) {
        if (faltaIdioma(f, i)) chips.appendChild(el('span', 'etiqueta falta', 'Falta ' + i.toUpperCase()));
      });
    }
    pintarChips();

    function cambios() {
      var c = {};
      IDIOMAS.forEach(function (par) {
        if (campos[par[0]].value !== f[par[0]]) c[par[0]] = campos[par[0]].value;
      });
      return c;
    }
    function marcar() {
      var hay = Object.keys(cambios()).length > 0;
      boton.disabled = !hay;
      caja.classList.toggle('sucio', hay);
      if (hay) sucias.add(f.clave); else sucias.delete(f.clave);
      if (hay) { estado.textContent = ''; estado.className = 'estado'; }
      actualizarPendientes();
    }

    IDIOMAS.forEach(function (par) {
      var t = campos[par[0]];
      t.addEventListener('input', function () { ajustarAltura(t); marcar(); });
      t.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          if (!boton.disabled) boton.click();
        }
      });
    });

    boton.addEventListener('click', async function () {
      var c = cambios();
      if (Object.prototype.hasOwnProperty.call(c, 'es') && !c.es.trim()) {
        estado.textContent = 'El español no puede quedar vacío.';
        estado.className = 'estado mal';
        return;
      }
      boton.disabled = true;
      estado.textContent = 'Guardando…';
      estado.className = 'estado';
      try {
        var r = await api('PUT', '/contenido/' + encodeURIComponent(f.clave), c);
        Object.keys(r.valores).forEach(function (i) {
          f[i] = r.valores[i];
          campos[i].value = r.valores[i];
          ajustarAltura(campos[i]);
        });
        pintarChips();
        marcar();
        estado.textContent = r.ajustado
          ? 'Guardado. Se quitó formato no permitido (revisa el texto).'
          : 'Guardado ✓ Ya se ve en la web.';
        estado.className = 'estado ok';
        actualizarResumen(filtradas().length);
      } catch (e) {
        boton.disabled = false;
        estado.className = 'estado mal';
        estado.textContent = e.status === 401
          ? 'La sesión caducó. Copia tu texto, recarga la página y vuelve a entrar.'
          : e.message;
      }
    });

    caja._ajustar = function () { IDIOMAS.forEach(function (p) { ajustarAltura(campos[p[0]]); }); };
    return caja;
  }

  /* ------------------------------ la lista ------------------------------ */
  function pintarLista() {
    var lista = $('lista');
    lista.replaceChildren();
    var visibles = filtradas();
    actualizarResumen(visibles.length);

    if (visibles.length === 0) {
      lista.appendChild(el('p', 'suave', 'No hay textos con ese filtro.'));
      return;
    }

    var grupos = new Map();
    visibles.forEach(function (f) {
      if (!grupos.has(f.seccion)) grupos.set(f.seccion, []);
      grupos.get(f.seccion).push(f);
    });

    // Con una página elegida o una búsqueda, las secciones salen abiertas; con
    // "todas las páginas" y sin búsqueda, cerradas, para no pintar cientos de campos.
    var abrir = Boolean($('filtro-pagina').value || $('filtro-texto').value.trim() || $('filtro-faltan').checked);
    var pintados = 0;

    grupos.forEach(function (items, seccion) {
      var d = el('details', 'seccion');
      var s = el('summary', '');
      s.appendChild(el('span', '', etiquetaSeccion(items[0])));
      s.appendChild(el('span', 'cuenta', items.length + (items.length === 1 ? ' texto' : ' textos')));
      d.appendChild(s);

      var cuerpo = el('div', 'seccion-cuerpo');
      var lleno = false;
      function llenar() {
        if (lleno) return;
        lleno = true;
        items.forEach(function (f) {
          var fila = crearFila(f);
          cuerpo.appendChild(fila);
        });
        Array.prototype.forEach.call(cuerpo.children, function (c) { if (c._ajustar) c._ajustar(); });
      }
      d.appendChild(cuerpo);
      d.addEventListener('toggle', function () { if (d.open) llenar(); });

      if (abrir && pintados < MAX_RENDER) {
        d.open = true;
        pintados += items.length;
      }
      lista.appendChild(d);
    });

    if (abrir && pintados >= MAX_RENDER) {
      lista.appendChild(el('p', 'suave', 'Hay muchas secciones: las que no se abrieron solas se abren pulsando en ellas.'));
    }
  }

  /* El filtro redibuja la lista y descartaría lo escrito sin guardar. */
  function confirmarDescarte() {
    if (sucias.size === 0) return true;
    if (!window.confirm('Tienes cambios sin guardar. Si sigues, se pierden. ¿Continuar?')) return false;
    sucias.clear();
    actualizarPendientes();
    return true;
  }

  function prepararFiltros() {
    var sel = $('filtro-pagina');
    sel.replaceChildren();
    var todas = el('option', '', 'Todas las páginas');
    todas.value = '';
    sel.appendChild(todas);
    PAGINAS.forEach(function (p) {
      var o = el('option', '', p[1]);
      o.value = p[0];
      sel.appendChild(o);
    });
    sel.value = 'index';

    var previo = { pagina: sel.value, texto: '', faltan: false };
    function alCambiar() {
      if (!confirmarDescarte()) {
        sel.value = previo.pagina;
        $('filtro-texto').value = previo.texto;
        $('filtro-faltan').checked = previo.faltan;
        return;
      }
      previo = { pagina: sel.value, texto: $('filtro-texto').value, faltan: $('filtro-faltan').checked };
      pintarLista();
    }
    sel.addEventListener('change', alCambiar);
    $('filtro-faltan').addEventListener('change', alCambiar);
    var temporizador;
    $('filtro-texto').addEventListener('input', function () {
      clearTimeout(temporizador);
      temporizador = setTimeout(alCambiar, 250);
    });
  }

  /* ------------------------------ arranque ------------------------------ */
  async function cargarPanel() {
    mostrar('carga');
    try {
      var datos = await api('GET', '/contenido');
      filas = datos.filas;
      $('usuario').textContent = datos.email;
      $('aviso-panel').hidden = true;
      sucias.clear();
      actualizarPendientes();
      mostrar('panel');
      pintarLista();
    } catch (e) {
      if (e.status === 401) return mostrar('login');
      mostrar('panel');
      filas = [];
      $('lista').replaceChildren();
      $('resumen').textContent = '';
      $('aviso-panel').hidden = false;
      $('aviso-panel').textContent = e.message;
    }
  }

  $('form-login').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var f = ev.target;
    var boton = f.querySelector('button');
    $('error-login').textContent = '';
    boton.disabled = true;
    try {
      await api('POST', '/login', { email: f.email.value, password: f.password.value });
      f.password.value = '';
      await cargarPanel();
    } catch (e) {
      $('error-login').textContent = e.message;
    } finally {
      boton.disabled = false;
    }
  });

  $('salir').addEventListener('click', async function () {
    if (!confirmarDescarte()) return;
    try { await api('POST', '/logout', {}); } catch (e) { /* da igual: se vuelve al login */ }
    filas = [];
    $('lista').replaceChildren();
    mostrar('login');
  });

  window.addEventListener('beforeunload', function (e) {
    if (sucias.size > 0) { e.preventDefault(); e.returnValue = ''; }
  });

  prepararFiltros();
  api('GET', '/sesion').then(
    function (d) { if (d.ok) cargarPanel(); else mostrar('login'); },
    function () { mostrar('login'); }
  );
})();
