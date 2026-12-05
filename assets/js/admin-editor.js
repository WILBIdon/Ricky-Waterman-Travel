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

  // Captura: así se intercepta el clic ANTES de que un <a> navegue o un
  // <button> dispare su propio onclick (por ejemplo, "Añadir al carrito").
  document.addEventListener('click', function (e) {
    if (popover.contains(e.target)) return; // los botones del popover tienen su propio listener

    var el = e.target.closest ? e.target.closest('.wm-editable') : null;
    if (el) {
      e.preventDefault();
      e.stopPropagation();
      abrirPopover(el);
      return;
    }
    if (activo) cerrarPopover();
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
