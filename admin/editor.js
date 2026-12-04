/* El editor de un texto. Dos modos:

   - texto plano: una caja de texto que crece sola.
   - con formato: lo que se ve es lo que sale. Negrita, cursiva, enlaces y los
     trozos de color de la web se ven tal cual, SIN código. Los iconos salen
     como una pieza que no se puede romper al escribir al lado.

   Por qué no se deja escribir HTML a mano: un `<span style="color:#fff">`
   borrado a medias rompe el diseño, y Ricky no tiene por qué saber qué es.

   Seguridad: el HTML que viene de la base NUNCA se mete con innerHTML. Se
   interpreta en un documento inerte (DOMParser, que no ejecuta nada) y se
   reconstruye pieza a pieza, solo con las etiquetas permitidas. Los colores se
   ven con clases CSS (el panel no admite estilos en línea). El servidor vuelve
   a limpiar todo al guardar. */
(function () {
  'use strict';

  /* ---------- lo permitido (igual que lib/sanitizar.js en el servidor) ---------- */
  var ETIQUETAS = { STRONG: 'strong', B: 'strong', EM: 'em', I: 'em', SMALL: 'small', SPAN: 'span', A: 'a' };
  var PROPIEDADES = {
    'color': /^(#[0-9a-f]{3,8}|var\(--(gold|coral|mango|turq|turq-soft|sand|paper|ocean|deep|ink)\))$/i,
    'font-weight': /^(normal|bold|[1-9]00)$/,
    'margin-right': /^\d{1,3}px$/,
    'margin-left': /^\d{1,3}px$/
  };
  // Colores claros: sobre el fondo blanco del panel no se verían, así que se
  // les pone un fondo oscuro de cortesía (solo en el panel, no se guarda).
  var CLAROS = /^(#fff(fff)?|var\(--(gold|mango|turq-soft|sand|paper)\))$/i;

  var GLIFOS = {
    'fa-whatsapp': '💬', 'fa-arrow-right': '→', 'fa-circle-info': 'ⓘ', 'fa-bed': '🛏',
    'fa-utensils': '🍴', 'fa-water': '🌊', 'fa-person-swimming': '🏊', 'fa-fire': '🔥',
    'fa-people-group': '👥', 'fa-user': '👤', 'fa-bell': '🔔', 'fa-glasses': '👓'
  };

  function glifoDe(clases) {
    var partes = clases.split(/\s+/);
    for (var i = 0; i < partes.length; i++) if (GLIFOS[partes[i]]) return GLIFOS[partes[i]];
    return '◆';
  }

  /* "color: #fff; font-weight: 800" → solo las declaraciones permitidas. */
  function estiloSeguro(texto) {
    var salida = [];
    String(texto || '').split(';').forEach(function (d) {
      var i = d.indexOf(':');
      if (i < 1) return;
      var prop = d.slice(0, i).trim().toLowerCase();
      var val = d.slice(i + 1).trim();
      if (PROPIEDADES[prop] && PROPIEDADES[prop].test(val)) salida.push([prop, val]);
    });
    return salida;
  }

  /* Cómo se VE un estilo dentro del editor: con clases de app.css, no con un
     atributo style. El navegador, al aplicar negrita o dividir un trozo, copia
     los estilos en línea, y la política de seguridad del panel (que no admite
     ninguno) lo bloquea y llena la consola de errores. Las clases se copian sin
     problema. Lo que se GUARDA no depende de esto: sale de data-estilo. */
  function clasesDeEstilo(prop, val) {
    var v = val.toLowerCase();
    if (prop === 'color') {
      if (v === '#fff' || v === '#ffffff') return ['c-blanco'];
      var m = /^var\(--([a-z-]+)\)$/.exec(v);
      return m ? ['c-' + m[1]] : [];
    }
    if (prop === 'font-weight') {
      if (v === 'bold' || v === '600' || v === '700') return ['w-700'];
      if (v === '800' || v === '900') return ['w-800'];
    }
    return [];
  }

  function enlaceSeguro(h) {
    h = String(h || '').trim();
    return /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(h) ? h : '';
  }

  function escapar(t) {
    return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');
  }
  function escaparAtributo(t) {
    return t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  /* ------------------ del HTML guardado al editor (construir) ------------------ */
  function aplicarEstilo(nodo, textoEstilo) {
    var decl = estiloSeguro(textoEstilo);
    if (decl.length === 0) return;
    nodo.dataset.estilo = decl.map(function (d) { return d[0] + ':' + d[1]; }).join(';');
    decl.forEach(function (d) {
      clasesDeEstilo(d[0], d[1]).forEach(function (c) { nodo.classList.add(c); });
      if (d[0] === 'color' && CLAROS.test(d[1])) nodo.classList.add('claro');
    });
  }

  function construir(origen, destino, iconos) {
    Array.prototype.forEach.call(origen.childNodes, function (n) {
      if (n.nodeType === 3) {
        destino.appendChild(document.createTextNode(n.nodeValue));
        return;
      }
      if (n.nodeType !== 1) return;
      var tag = n.tagName;

      if (tag === 'BR') { destino.appendChild(document.createElement('br')); return; }

      if (tag === 'I' && /(^|\s)fa-/.test(n.getAttribute('class') || '')) {
        var clases = (n.getAttribute('class') || '').split(/\s+/).filter(function (c) { return /^[a-z0-9-]+$/i.test(c); }).join(' ');
        var est = estiloSeguro(n.getAttribute('style'));
        var html = '<i class="' + clases + '"' +
          (est.length ? ' style="' + est.map(function (d) { return d[0] + ':' + d[1]; }).join(';') + '"' : '') + '></i>';
        var chip = document.createElement('span');
        chip.className = 'icono-pieza';
        chip.contentEditable = 'false';
        chip.dataset.icono = String(iconos.length);
        chip.title = 'Icono de la web. No se edita; puedes borrarlo con la tecla de retroceso.';
        chip.textContent = glifoDe(clases);
        iconos.push(html);
        destino.appendChild(chip);
        return;
      }

      if (ETIQUETAS[tag]) {
        var nuevo = document.createElement(ETIQUETAS[tag]);
        aplicarEstilo(nuevo, n.getAttribute('style'));
        if (tag === 'A') {
          var h = enlaceSeguro(n.getAttribute('href'));
          if (h) nuevo.setAttribute('href', h);
        }
        destino.appendChild(nuevo);
        construir(n, nuevo, iconos);
        return;
      }
      // Etiqueta que no se admite: se conserva su texto, no la etiqueta.
      construir(n, destino, iconos);
    });
  }

  /* ------------------ del editor al HTML que se guarda (serializar) ------------------ */
  function serializar(raiz, iconos) {
    var salida = '';

    function recorrer(nodo) {
      Array.prototype.forEach.call(nodo.childNodes, function (n) {
        if (n.nodeType === 3) { salida += escapar(n.nodeValue); return; }
        if (n.nodeType !== 1) return;
        var tag = n.tagName;

        if (tag === 'BR') { salida += '<br>'; return; }
        if (n.dataset && n.dataset.icono !== undefined) {
          salida += iconos[Number(n.dataset.icono)] || '';
          return;
        }
        // El navegador mete <div> o <p> al pulsar Intro: es un salto de línea.
        if (tag === 'DIV' || tag === 'P') {
          if (salida && !/<br>$/.test(salida)) salida += '<br>';
          recorrer(n);
          return;
        }
        if (ETIQUETAS[tag]) {
          var t = ETIQUETAS[tag];
          var attrs = '';
          if (n.dataset && n.dataset.estilo) attrs += ' style="' + escaparAtributo(n.dataset.estilo) + '"';
          if (tag === 'A') {
            var h = enlaceSeguro(n.getAttribute('href'));
            if (h) attrs += ' href="' + escaparAtributo(h) + '"';
          }
          var antes = salida.length;
          salida += '<' + t + attrs + '>';
          var inicio = salida.length;
          recorrer(n);
          if (salida.length === inicio) salida = salida.slice(0, antes); // vacío: se quita
          else salida += '</' + t + '>';
          return;
        }
        recorrer(n);
      });
    }
    recorrer(raiz);
    return salida.replace(/(<br>)+$/, '').trim();
  }

  function aEditor(valor, destino, iconos) {
    var doc = new DOMParser().parseFromString('<body>' + valor + '</body>', 'text/html');
    destino.replaceChildren();
    iconos.length = 0;
    construir(doc.body, destino, iconos);
  }

  /* ------------------ una caja de texto ------------------ */
  function ajustar(t) {
    t.style.height = 'auto';
    t.style.height = Math.max(46, t.scrollHeight + 2) + 'px';
  }

  /* opciones: { html, valor, lang, etiqueta, ayuda, alCambiar } */
  function crear(op) {
    var iconos = [];
    var nodo;
    var api = { html: !!op.html };

    if (op.html) {
      nodo = document.createElement('div');
      nodo.className = 'editor editor-formato';
      nodo.contentEditable = 'true';
      nodo.spellcheck = true;
      nodo.lang = op.lang || 'es';
      nodo.setAttribute('role', 'textbox');
      nodo.setAttribute('aria-multiline', 'true');
      if (op.etiqueta) nodo.setAttribute('aria-label', op.etiqueta);
      if (op.ayuda) nodo.dataset.ayuda = op.ayuda;

      nodo.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          document.execCommand('insertLineBreak');
        }
      });
      // Pegar siempre como texto simple: de Word o de una web llegaría basura.
      nodo.addEventListener('paste', function (e) {
        e.preventDefault();
        var texto = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
        document.execCommand('insertText', false, texto.replace(/\s*\n\s*/g, ' '));
      });
      nodo.addEventListener('drop', function (e) { e.preventDefault(); });
      nodo.addEventListener('input', function () { if (op.alCambiar) op.alCambiar(); });

      aEditor(op.valor || '', nodo, iconos);
      api.valor = function () { return serializar(nodo, iconos); };
      api.poner = function (v) { aEditor(v || '', nodo, iconos); };
      api.vacio = function () { return api.valor().replace(/<[^>]*>/g, '').trim() === '' && !/data-icono/.test(nodo.innerHTML); };
    } else {
      nodo = document.createElement('textarea');
      nodo.className = 'editor editor-plano';
      nodo.rows = 1;
      nodo.value = op.valor || '';
      nodo.spellcheck = true;
      nodo.lang = op.lang || 'es';
      nodo.maxLength = 4000;
      if (op.etiqueta) nodo.setAttribute('aria-label', op.etiqueta);
      nodo.addEventListener('input', function () { ajustar(nodo); if (op.alCambiar) op.alCambiar(); });
      api.valor = function () { return nodo.value; };
      api.poner = function (v) { nodo.value = v || ''; ajustar(nodo); };
      api.vacio = function () { return nodo.value.trim() === ''; };
      api.ajustar = function () { ajustar(nodo); };
    }

    api.nodo = nodo;
    api.enfocar = function () { nodo.focus(); };
    // Lo que valdría "sin tocar nada": sirve para saber si el usuario cambió algo
    // aunque el HTML original no sea idéntico al que sale del editor (&copy; → ©).
    api.base = api.valor();
    api.reiniciarBase = function () { api.base = api.valor(); };
    api.cambiado = function () { return api.valor() !== api.base; };
    return api;
  }

  /* ------------------ la barra de formato (Negrita, Cursiva, Enlace) ------------------ */
  // Un único oyente para todas las barras (hay una por tarjeta); las barras que
  // ya no están en la página se van retirando solas.
  var barras = new Set();
  function repintarBarras() {
    var activo = document.activeElement;
    barras.forEach(function (b) {
      if (!b.caja.isConnected) { barras.delete(b); return; }
      var mio = b.esMio(activo);
      b.negrita.classList.toggle('on', mio && document.queryCommandState('bold'));
      b.cursiva.classList.toggle('on', mio && document.queryCommandState('italic'));
    });
  }
  document.addEventListener('selectionchange', repintarBarras);

  function barra(esMio) {
    var caja = document.createElement('div');
    caja.className = 'barra-formato';
    caja.setAttribute('role', 'toolbar');
    caja.setAttribute('aria-label', 'Formato del texto');

    function boton(texto, titulo, clase, accion) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fmt ' + clase;
      b.textContent = texto;
      b.title = titulo;
      b.setAttribute('aria-label', titulo);
      // mousedown + preventDefault: el clic no le quita el foco (ni la selección) al texto.
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () {
        var activo = document.activeElement;
        if (!esMio(activo)) return;
        accion(activo);
        activo.dispatchEvent(new Event('input', { bubbles: true }));
        // Aplicar negrita no cambia la selección, así que no hay "selectionchange":
        // se repinta a mano para que el botón se vea encendido.
        repintarBarras();
      });
      caja.appendChild(b);
      return b;
    }

    var negrita = boton('Negrita', 'Poner el texto seleccionado en negrita (Ctrl+B)', 'fmt-negrita', function () { document.execCommand('bold'); });
    var cursiva = boton('Cursiva', 'Poner el texto seleccionado en cursiva (Ctrl+I)', 'fmt-cursiva', function () { document.execCommand('italic'); });
    boton('Enlace', 'Poner un enlace al texto seleccionado', 'fmt-enlace', function () {
      var sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        window.alert('Primero selecciona con el ratón las palabras que quieres convertir en enlace.');
        return;
      }
      var url = window.prompt('¿A dónde lleva el enlace? Escribe la dirección completa, por ejemplo https://…', 'https://');
      if (!url) return;
      url = url.trim();
      if (/^www\./i.test(url)) url = 'https://' + url;
      if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) {
        window.alert('Esa dirección no vale. Tiene que empezar por https://, mailto: o tel:');
        return;
      }
      document.execCommand('createLink', false, url);
    });
    boton('Quitar enlace', 'Quitar el enlace del texto seleccionado', 'fmt-quitar', function () { document.execCommand('unlink'); });

    // Resalta Negrita / Cursiva cuando el cursor está en un trozo en negrita o cursiva.
    barras.add({ caja: caja, negrita: negrita, cursiva: cursiva, esMio: esMio });
    return caja;
  }

  window.Editor = { crear: crear, barra: barra, serializar: serializar };
})();
