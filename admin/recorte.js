/* El mini editor de fotos: elegir el encuadre y dejar la foto lista para la web.

   Idea clave: el recuadro tiene SIEMPRE la forma que ya tiene esa foto en la
   web (cuadrada, panorámica, vertical…). Así no se puede subir una foto con la
   forma equivocada, y Ricky solo decide qué parte se ve (mueve y hace zoom).
   No se fuerza una forma única para todas: solo 9 de las 47 fotos son
   cuadradas, y recortar a cuadrado una portada panorámica la estropearía.

   Lo que sale es siempre igual de "limpio": WebP, lado largo máximo 1920 px y
   unos 450 KB como objetivo, sin que Ricky tenga que saber de tamaños. */
(function () {
  'use strict';

  var MAX_LADO = 1920;      // px del lado largo, como mucho
  var OBJETIVO_KB = 450;    // peso al que se intenta llegar
  var MIN_LADO = 400;       // por debajo, la foto se vería borrosa: no se admite
  var AVISO_LADO = 1000;    // por debajo, se avisa pero se deja
  var ZOOM_MAX = 4;

  var FORMAS = [
    [1, 1, 'cuadrada 1:1'], [4, 3, 'horizontal 4:3'], [3, 2, 'horizontal 3:2'], [16, 9, 'horizontal 16:9'],
    [3, 4, 'vertical 3:4'], [2, 3, 'vertical 2:3'], [9, 16, 'vertical 9:16']
  ];

  function nombreForma(r) {
    for (var i = 0; i < FORMAS.length; i++) {
      var f = FORMAS[i][0] / FORMAS[i][1];
      if (Math.abs(r - f) / f < 0.04) return FORMAS[i][2];
    }
    if (r >= 2.2) return 'panorámica';
    return r > 1 ? 'horizontal' : 'vertical';
  }

  function peso(bytes) {
    return bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }
  function aBlob(canvas, tipo, calidad) {
    return new Promise(function (ok) { canvas.toBlob(ok, tipo, calidad); });
  }
  function el(tag, clase, texto) {
    var e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  /* ----------- de la zona elegida al archivo final ----------- */
  async function producir(bmp, zona, maxMb) {
    var k = Math.min(1, MAX_LADO / Math.max(zona.sw, zona.sh));
    var ancho = Math.max(1, Math.round(zona.sw * k));
    var alto = Math.max(1, Math.round(zona.sh * k));
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    var tipo = 'image/webp';
    var blob = null;

    for (var ronda = 0; ronda < 6; ronda++) {
      canvas.width = ancho;
      canvas.height = alto;
      if (tipo === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ancho, alto); }
      ctx.drawImage(bmp, zona.sx, zona.sy, zona.sw, zona.sh, 0, 0, ancho, alto);
      var calidades = [0.85, 0.78, 0.7, 0.62];
      for (var i = 0; i < calidades.length; i++) {
        blob = await aBlob(canvas, tipo, calidades[i]);
        if (!blob) throw new Error('No se pudo preparar la foto. Prueba con otra.');
        // Un navegador sin WebP devuelve PNG (que pesa mucho): se pasa a JPG.
        if (tipo === 'image/webp' && blob.type !== 'image/webp') { tipo = 'image/jpeg'; ronda = -1; break; }
        if (blob.size <= OBJETIVO_KB * 1024) return { blob: blob, ancho: ancho, alto: alto };
      }
      if (ronda === -1) { ancho = Math.round(ancho); continue; }
      ancho = Math.max(1, Math.round(ancho * 0.85));
      alto = Math.max(1, Math.round(alto * 0.85));
    }
    if (blob && blob.size <= maxMb * 1024 * 1024) return { blob: blob, ancho: canvas.width, alto: canvas.height };
    throw new Error('No se consiguió reducir esa foto lo bastante. Prueba con otra.');
  }

  /* ------------------------------ la ventana ------------------------------ */
  /* opciones: { archivo, ratio, maxMb, titulo }
     Devuelve { blob, ancho, alto } o null si se cancela. Rechaza con un Error
     de mensaje claro si el archivo no sirve. */
  async function abrir(op) {
    if (!/^image\/(jpeg|png|webp)$/.test(op.archivo.type)) {
      throw new Error('Esa no es una foto JPG, PNG o WebP. Elige otra.');
    }
    var bmp;
    try {
      bmp = await createImageBitmap(op.archivo);
    } catch (e) {
      throw new Error('No se pudo abrir esa foto. Puede estar dañada; prueba con otra.');
    }
    if (Math.max(bmp.width, bmp.height) < MIN_LADO) {
      var corta = bmp.width + '×' + bmp.height;
      if (bmp.close) bmp.close();
      throw new Error('Esa foto es demasiado pequeña (' + corta + ' px). Necesito una de al menos ' + MIN_LADO +
        ' px por el lado largo; con menos se vería borrosa en la web.');
    }

    var ratio = Math.min(3.5, Math.max(0.4, op.ratio || 4 / 3));
    var previo = document.activeElement;

    return new Promise(function (resolver) {
      var velo = el('div', 'modal');
      var caja = el('div', 'modal-caja');
      caja.setAttribute('role', 'dialog');
      caja.setAttribute('aria-modal', 'true');
      caja.setAttribute('aria-label', 'Ajustar la foto');
      velo.appendChild(caja);

      caja.appendChild(el('h3', 'modal-titulo', 'Ajusta la foto'));
      if (op.titulo) caja.appendChild(el('p', 'modal-sub', op.titulo));
      caja.appendChild(el('p', 'ayuda',
        'El recuadro tiene la forma de esta foto en la web (' + nombreForma(ratio) + '), así que lo que ves dentro es lo que saldrá. ' +
        'Arrastra la foto para moverla y usa el zoom para acercarla.'));

      var marcoCaja = el('div', 'recorte-zona');
      var marco = el('div', 'recorte-marco');
      var lienzo = document.createElement('canvas');
      lienzo.className = 'recorte-lienzo';
      lienzo.tabIndex = 0;
      lienzo.setAttribute('role', 'img');
      lienzo.setAttribute('aria-label', 'Foto a encuadrar. Flechas para moverla, más y menos para el zoom.');
      marco.appendChild(lienzo);
      marcoCaja.appendChild(marco);
      caja.appendChild(marcoCaja);

      var controles = el('div', 'recorte-controles');
      var etZoom = el('label', 'recorte-zoom');
      etZoom.appendChild(el('span', '', 'Zoom'));
      var deslizador = document.createElement('input');
      deslizador.type = 'range';
      deslizador.min = '1';
      deslizador.max = String(ZOOM_MAX);
      deslizador.step = '0.01';
      deslizador.value = '1';
      etZoom.appendChild(deslizador);
      controles.appendChild(etZoom);
      var centrar = el('button', 'boton boton-suave', 'Centrar');
      centrar.type = 'button';
      controles.appendChild(centrar);
      caja.appendChild(controles);

      var info = el('p', 'recorte-info');
      info.setAttribute('aria-live', 'polite');
      caja.appendChild(info);

      var pie = el('div', 'modal-pie');
      var cancelar = el('button', 'boton boton-suave', 'Cancelar');
      cancelar.type = 'button';
      var aceptar = el('button', 'boton', 'Usar este encuadre');
      aceptar.type = 'button';
      pie.appendChild(cancelar);
      pie.appendChild(aceptar);
      caja.appendChild(pie);
      document.body.appendChild(velo);
      document.body.classList.add('con-modal');

      /* ---- geometría ---- */
      var vw = 0, vh = 0, dpr = 1;
      var zoom = 1, cx = bmp.width / 2, cy = bmp.height / 2;

      function cubrir() { return Math.max(vw / bmp.width, vh / bmp.height); }
      function esc() { return cubrir() * zoom; }
      function limitar() {
        var mw = vw / (2 * esc()), mh = vh / (2 * esc());
        cx = Math.min(bmp.width - mw, Math.max(mw, cx));
        cy = Math.min(bmp.height - mh, Math.max(mh, cy));
      }
      function zona() {
        var e = esc();
        var sw = vw / e, sh = vh / e;
        return { sx: cx - sw / 2, sy: cy - sh / 2, sw: sw, sh: sh };
      }

      function pintar() {
        limitar();
        var ctx = lienzo.getContext('2d');
        var e = esc();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, lienzo.width, lienzo.height);
        ctx.setTransform(dpr * e, 0, 0, dpr * e, dpr * (vw / 2 - cx * e), dpr * (vh / 2 - cy * e));
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bmp, 0, 0);
        var z = zona();
        var lado = Math.round(Math.max(z.sw, z.sh));
        info.className = 'recorte-info' + (lado < AVISO_LADO ? ' aviso' : '');
        info.textContent = lado < AVISO_LADO
          ? 'Con este zoom la zona elegida mide solo ' + Math.round(z.sw) + '×' + Math.round(z.sh) + ' px: puede verse borrosa en la web. Prueba con menos zoom.'
          : 'Zona elegida: ' + Math.round(z.sw) + '×' + Math.round(z.sh) + ' px. Se ajustará sola a un tamaño y peso ligeros para la web.';
        deslizador.value = String(zoom);
      }

      function medir() {
        var ancho = Math.min(caja.clientWidth - 40, 680);
        var alto = Math.round(window.innerHeight * 0.48);
        var w = ancho, h = ancho / ratio;
        if (h > alto) { h = alto; w = alto * ratio; }
        vw = Math.max(120, Math.round(w));
        vh = Math.max(90, Math.round(h));
        dpr = window.devicePixelRatio || 1;
        marco.style.width = vw + 'px';
        marco.style.height = vh + 'px';
        lienzo.width = Math.round(vw * dpr);
        lienzo.height = Math.round(vh * dpr);
        lienzo.style.width = vw + 'px';
        lienzo.style.height = vh + 'px';
        pintar();
      }

      /* ---- interacción: arrastrar, rueda, teclado, deslizador ---- */
      var arrastre = null;
      lienzo.addEventListener('pointerdown', function (e) {
        arrastre = { x: e.clientX, y: e.clientY };
        lienzo.setPointerCapture(e.pointerId);
        lienzo.classList.add('arrastrando');
      });
      lienzo.addEventListener('pointermove', function (e) {
        if (!arrastre) return;
        var k = esc();
        cx -= (e.clientX - arrastre.x) / k;
        cy -= (e.clientY - arrastre.y) / k;
        arrastre = { x: e.clientX, y: e.clientY };
        pintar();
      });
      function soltar() { arrastre = null; lienzo.classList.remove('arrastrando'); }
      lienzo.addEventListener('pointerup', soltar);
      lienzo.addEventListener('pointercancel', soltar);

      function cambiarZoom(z) { zoom = Math.min(ZOOM_MAX, Math.max(1, z)); pintar(); }
      lienzo.addEventListener('wheel', function (e) {
        e.preventDefault();
        cambiarZoom(zoom * (1 - e.deltaY * 0.0015));
      }, { passive: false });
      deslizador.addEventListener('input', function () { cambiarZoom(Number(deslizador.value)); });
      centrar.addEventListener('click', function () {
        zoom = 1; cx = bmp.width / 2; cy = bmp.height / 2; pintar();
      });
      lienzo.addEventListener('keydown', function (e) {
        var paso = 24 / esc();
        var usado = true;
        if (e.key === 'ArrowLeft') cx -= paso;
        else if (e.key === 'ArrowRight') cx += paso;
        else if (e.key === 'ArrowUp') cy -= paso;
        else if (e.key === 'ArrowDown') cy += paso;
        else if (e.key === '+' || e.key === '=') zoom = Math.min(ZOOM_MAX, zoom * 1.1);
        else if (e.key === '-') zoom = Math.max(1, zoom / 1.1);
        else usado = false;
        if (usado) { e.preventDefault(); pintar(); }
      });

      /* ---- cerrar ---- */
      function cerrar(resultado) {
        window.removeEventListener('resize', medir);
        document.removeEventListener('keydown', teclas, true);
        velo.remove();
        document.body.classList.remove('con-modal');
        if (bmp.close) bmp.close();
        if (previo && previo.focus) previo.focus();
        resolver(resultado);
      }
      function teclas(e) {
        if (e.key === 'Escape') { e.preventDefault(); cerrar(null); return; }
        if (e.key !== 'Tab') return;
        // El foco se queda dentro de la ventana.
        var foco = Array.prototype.filter.call(caja.querySelectorAll('button, input, canvas[tabindex]'), function (n) { return !n.disabled; });
        var i = foco.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); foco[foco.length - 1].focus(); }
        else if (!e.shiftKey && i === foco.length - 1) { e.preventDefault(); foco[0].focus(); }
      }
      document.addEventListener('keydown', teclas, true);
      window.addEventListener('resize', medir);
      cancelar.addEventListener('click', function () { cerrar(null); });

      aceptar.addEventListener('click', async function () {
        aceptar.disabled = true;
        cancelar.disabled = true;
        aceptar.textContent = 'Preparando…';
        try {
          var z = zona();
          var r = await producir(bmp, z, op.maxMb || 8);
          r.origen = op.archivo.size;
          // producir() usa el bitmap: se cierra después, en cerrar().
          cerrar(r);
        } catch (e) {
          aceptar.disabled = false;
          cancelar.disabled = false;
          aceptar.textContent = 'Usar este encuadre';
          info.className = 'recorte-info aviso';
          info.textContent = e.message;
        }
      });

      medir();
      lienzo.focus();
    });
  }

  window.Recorte = { abrir: abrir, nombreForma: nombreForma, peso: peso };
})();
