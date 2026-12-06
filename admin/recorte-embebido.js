/* Traduce postMessage <-> window.Recorte.abrir(), para el iframe de
   recorte-embebido.html (ver el comentario de ese archivo). Valida el
   origen en los dos sentidos: ni recibe de otra web, ni contesta a otra. */
(function () {
  'use strict';
  var ORIGEN = window.location.origin;

  window.addEventListener('message', function (e) {
    if (e.origin !== ORIGEN) return;
    var d = e.data || {};
    if (d.tipo !== 'recorte-pedido') return;

    window.Recorte.abrir({
      archivo: d.archivo,
      ratio: d.ratio,
      maxMb: d.maxMb,
      titulo: d.titulo
    }).then(function (resultado) {
      // resultado es null si se canceló, { blob, ancho, alto, origen } si se confirmó.
      parent.postMessage({ tipo: 'recorte-resultado', ok: true, resultado: resultado }, ORIGEN);
    }).catch(function (err) {
      parent.postMessage({ tipo: 'recorte-resultado', ok: false, error: (err && err.message) || 'No se pudo abrir la foto.' }, ORIGEN);
    });
  });

  // El padre puede mandar el archivo antes de que este script termine de
  // cargar; este aviso le dice cuándo ya puede hacerlo con seguridad.
  parent.postMessage({ tipo: 'recorte-listo' }, ORIGEN);
})();
