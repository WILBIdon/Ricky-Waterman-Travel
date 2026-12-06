/* Editor visual — clic sobre un texto resaltado de la página real para
   cambiarlo. Solo se carga cuando el servidor ya comprobó la sesión del
   panel (ver views/parciales/admin-barra.njk y server.js); este archivo no
   tiene su propia lógica de permisos, confía en que si está aquí es porque
   corresponde.

   Guarda con el MISMO PUT /admin/api/contenido/:clave que usa la lista de
   campos del panel (admin/editor.js) — mismo saneado, misma validación.
   window.WM_IDIOMA lo pone admin-barra.njk: el idioma que se está viendo
   (es/de/en, según la URL). */
(function () {
  'use strict';

  var popover = document.getElementById('wm-popover');
  if (!popover) return; // defensivo: si la barra no inyectó el popover, no hay nada que hacer

  var nombreCampo = popover.querySelector('.wm-campo-nombre');
  var textarea = popover.querySelector('textarea');
  var estado = popover.querySelector('.wm-estado-popover');
  var btnGuardar = popover.querySelector('.wm-guardar');
  var btnCancelar = popover.querySelector('.wm-cancelar');

  var activo = null; // el <span class="wm-editable"> que se está editando

  function cerrarPopover() {
    popover.classList.remove('wm-abierto');
    if (activo) activo.classList.remove('wm-activo');
    activo = null;
    estado.textContent = '';
  }

  function abrirPopover(el) {
    if (activo) activo.classList.remove('wm-activo');
    activo = el;
    activo.classList.add('wm-activo');

    var tipo = el.getAttribute('data-tipo');
    var campo = el.getAttribute('data-campo') || el.getAttribute('data-clave');
    nombreCampo.textContent = campo;
    // tipo "html" conserva etiquetas (<strong>, enlaces...); tipo "texto" es
    // el texto visible tal cual (textContent ya decodifica las entidades).
    textarea.value = tipo === 'html' ? el.innerHTML : el.textContent;
    estado.textContent = '';
    popover.classList.add('wm-abierto');
    textarea.focus();
  }

  /* PUT al mismo endpoint que usa el panel: body = { [idioma]: valor }.
     Devuelve una promesa con lo que de verdad quedó guardado (puede diferir
     de lo enviado: el servidor sanea el HTML), y si se tuvo que quitar algo
     no permitido (`ajustado`). */
  function guardar(clave, idioma, valor) {
    var cuerpo = {};
    cuerpo[idioma] = valor;
    return fetch('/admin/api/contenido/' + encodeURIComponent(clave), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin': '1' },
      body: JSON.stringify(cuerpo)
    }).then(function (res) {
      return res.json().then(function (datos) {
        if (!res.ok || !datos.ok) {
          throw new Error(datos.error || ('El servidor respondió ' + res.status));
        }
        return { valor: datos.valores[idioma], ajustado: Boolean(datos.ajustado) };
      });
    });
  }

  btnGuardar.addEventListener('click', function () {
    if (!activo) return;
    var clave = activo.getAttribute('data-clave');
    var tipo = activo.getAttribute('data-tipo');
    estado.textContent = 'Guardando…';
    guardar(clave, window.WM_IDIOMA, textarea.value).then(function (r) {
      if (tipo === 'html') activo.innerHTML = r.valor;
      else activo.textContent = r.valor;
      if (r.ajustado) {
        estado.textContent = '⚠ Guardado (se quitó algo de formato no permitido)';
      } else {
        estado.textContent = '✓ Guardado';
        setTimeout(cerrarPopover, 700);
      }
    }).catch(function (err) {
      estado.textContent = '✗ ' + err.message;
    });
  });

  btnCancelar.addEventListener('click', cerrarPopover);

  /* --------------------------- fotos --------------------------- */
  // 8 MB: tiene que coincidir con MAX_BYTES de lib/medios.js (el servidor
  // igual lo exige de verdad; esto es solo para avisar antes de intentarlo).
  var MAX_MB_FOTO = 8;

  var popoverFoto = document.getElementById('wm-popover-foto');
  var nombreFoto = popoverFoto && popoverFoto.querySelector('.wm-campo-nombre');
  var previewFoto = popoverFoto && popoverFoto.querySelector('img');
  var inputFoto = popoverFoto && popoverFoto.querySelector('input[type=file]');
  var btnCambiarFoto = popoverFoto && popoverFoto.querySelector('.wm-cambiar-foto');
  var btnRestaurarFoto = popoverFoto && popoverFoto.querySelector('.wm-restaurar-foto');
  var btnCancelarFoto = popoverFoto && popoverFoto.querySelector('.wm-cancelar-foto');
  var estadoFoto = popoverFoto && popoverFoto.querySelector('.wm-estado-foto');

  var fotoActiva = null; // { el, ruta } — el <img> real de la página y su ruta del repo

  function cerrarPopoverFoto() {
    if (!popoverFoto) return;
    popoverFoto.classList.remove('wm-abierto');
    if (fotoActiva) fotoActiva.el.classList.remove('wm-activo');
    fotoActiva = null;
    estadoFoto.textContent = '';
  }

  function abrirPopoverFoto(el) {
    if (!popoverFoto) return;
    if (fotoActiva) fotoActiva.el.classList.remove('wm-activo');
    fotoActiva = { el: el, ruta: decodeURIComponent(el.getAttribute('data-foto-ruta')) };
    el.classList.add('wm-activo');

    nombreFoto.textContent = el.getAttribute('alt') || fotoActiva.ruta.split('/').pop();
    previewFoto.src = el.currentSrc || el.src;
    estadoFoto.textContent = '';
    popoverFoto.classList.add('wm-abierto');
  }

  /* Abre admin/recorte-embebido.html en un <iframe> y le pide que recorte
     `archivo`, reusando el MISMO recorte.js del panel (ver ese archivo:
     por qué un iframe y no cargar su CSS directo en esta página). Devuelve
     una promesa con lo que window.Recorte.abrir() habría devuelto: null si
     se canceló, { blob, ancho, alto, origen } si se confirmó. */
  function abrirRecorte(archivo, ratio, titulo) {
    return new Promise(function (resolve, reject) {
      var iframe = document.createElement('iframe');
      iframe.src = '/admin/recorte-embebido.html';
      iframe.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:none;' +
        'z-index:100001;background:rgba(13,34,56,.55)';

      function limpiar() {
        window.removeEventListener('message', alMensaje);
        iframe.remove();
      }
      function alMensaje(e) {
        if (e.origin !== window.location.origin || e.source !== iframe.contentWindow) return;
        var d = e.data || {};
        if (d.tipo === 'recorte-listo') {
          iframe.contentWindow.postMessage(
            { tipo: 'recorte-pedido', archivo: archivo, ratio: ratio, maxMb: MAX_MB_FOTO, titulo: titulo },
            window.location.origin
          );
          return;
        }
        if (d.tipo === 'recorte-resultado') {
          limpiar();
          if (d.ok) resolve(d.resultado);
          else reject(new Error(d.error || 'No se pudo abrir la foto.'));
        }
      }
      window.addEventListener('message', alMensaje);
      document.body.appendChild(iframe);
    });
  }

  if (popoverFoto) {
    btnCambiarFoto.addEventListener('click', function () { if (inputFoto) inputFoto.click(); });
    btnCancelarFoto.addEventListener('click', cerrarPopoverFoto);

    inputFoto.addEventListener('change', function () {
      var archivo = inputFoto.files && inputFoto.files[0];
      inputFoto.value = '';
      if (!archivo || !fotoActiva) return;
      var el = fotoActiva.el, ruta = fotoActiva.ruta;
      estadoFoto.textContent = 'Abriendo la foto…';
      // El recuadro respeta la forma que la foto ya tiene en la página —
      // igual que hace admin/fotos.js, pero leyendo la imagen REAL de la
      // página en vez de una copia aparte.
      var ratio = (el.naturalWidth && el.naturalHeight) ? (el.naturalWidth / el.naturalHeight) : (4 / 3);
      abrirRecorte(archivo, ratio, el.getAttribute('alt') || ruta)
        .then(function (r) {
          if (!r) { estadoFoto.textContent = ''; return; } // se canceló el recorte
          estadoFoto.textContent = 'Subiendo la foto…';
          return fetch('/admin/api/medios?ruta=' + encodeURIComponent(ruta), {
            method: 'PUT',
            headers: { 'Content-Type': r.blob.type, 'x-admin': '1' },
            body: r.blob
          }).then(function (res) {
            return res.json().then(function (datos) {
              if (!res.ok || !datos.ok) throw new Error(datos.error || ('El servidor respondió ' + res.status));
              el.src = datos.vista;
              estadoFoto.textContent = '✓ Foto cambiada';
              setTimeout(cerrarPopoverFoto, 900);
            });
          });
        })
        .catch(function (err) { estadoFoto.textContent = '✗ ' + err.message; });
    });

    btnRestaurarFoto.addEventListener('click', function () {
      if (!fotoActiva) return;
      if (!window.confirm('¿Volver a la foto original de la web? La que subiste se quita.')) return;
      var el = fotoActiva.el, ruta = fotoActiva.ruta;
      estadoFoto.textContent = 'Volviendo a la original…';
      fetch('/admin/api/medios?ruta=' + encodeURIComponent(ruta), { method: 'DELETE', headers: { 'x-admin': '1' } })
        .then(function (res) {
          return res.json().then(function (datos) {
            if (!res.ok || !datos.ok) throw new Error(datos.error || ('El servidor respondió ' + res.status));
            el.src = datos.vista;
            previewFoto.src = datos.vista;
            estadoFoto.textContent = '✓ Foto original restaurada';
            setTimeout(cerrarPopoverFoto, 900);
          });
        })
        .catch(function (err) { estadoFoto.textContent = '✗ ' + err.message; });
    });
  }

  // Captura: así se intercepta el clic ANTES de que un <a> navegue o un
  // <button> dispare su propio onclick (por ejemplo, "Añadir al carrito").
  document.addEventListener('click', function (e) {
    if (popover.contains(e.target)) return; // los botones del popover tienen su propio listener
    if (popoverFoto && popoverFoto.contains(e.target)) return;

    var elFoto = e.target.closest ? e.target.closest('.wm-foto') : null;
    if (elFoto) {
      e.preventDefault();
      e.stopPropagation();
      abrirPopoverFoto(elFoto);
      return;
    }
    var el = e.target.closest ? e.target.closest('.wm-editable') : null;
    if (el) {
      e.preventDefault();
      e.stopPropagation();
      abrirPopover(el);
      return;
    }
    if (activo) cerrarPopover();
    if (fotoActiva) cerrarPopoverFoto();
  }, true);

  // --- Panel de "textos ocultos" (alt, aria-label, SEO): cada fila se
  // guarda sola, con su propio botón, sin pasar por el popover de arriba. ---
  document.addEventListener('click', function (e) {
    var boton = e.target.closest ? e.target.closest('.wm-guardar-campo') : null;
    if (!boton) return;
    var fila = boton.closest('.wm-oculto-campo');
    var campo = fila.querySelector('textarea');
    var marcaEstado = fila.querySelector('.wm-estado');
    marcaEstado.textContent = 'Guardando…';
    guardar(campo.getAttribute('data-clave'), window.WM_IDIOMA, campo.value).then(function (r) {
      campo.value = r.valor;
      marcaEstado.textContent = r.ajustado ? '⚠ guardado, se ajustó el formato' : '✓ Guardado';
      setTimeout(function () { marcaEstado.textContent = ''; }, 1800);
    }).catch(function (err) {
      marcaEstado.textContent = '✗ ' + err.message;
    });
  });
})();
