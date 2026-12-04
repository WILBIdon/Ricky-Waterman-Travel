/* La pestaña de fotos. Cambiar una foto de la web en tres pasos: elegirla,
   ver cómo queda, confirmar.

   Qué hace el navegador antes de subir: reduce la foto (lado largo máximo
   2400 px) y la pasa a WebP. Una foto de móvil pesa 4-8 MB y la web no la
   necesita así; con esto pasa a unos 200-500 KB sin que se note. Ricky no
   tiene que saber de tamaños ni de formatos.

   Todo lo que viene del servidor se pinta con textContent, nunca con innerHTML. */
(function () {
  'use strict';

  var MAX_LADO = 2400;
  var env = null;        // { api, el, $, irATexto }
  var fotos = [];
  var maxMb = 8;
  var filtro = { pagina: '', texto: '', cambiadas: false };

  var PAGINAS = [
    ['', 'Todas'], ['index', 'Inicio'], ['ricky', 'Sobre Ricky'], ['destino-choroni', 'Choroní'],
    ['destino-margarita', 'Margarita'], ['destino-coche', 'Isla de Coche'],
    ['destino-roques', 'Los Roques'], ['comun', 'Menú y pie']
  ];

  /* --------------------------- preparar la foto --------------------------- */
  function pesoBonito(bytes) {
    return bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }

  function aBlob(canvas, tipo, calidad) {
    return new Promise(function (ok) { canvas.toBlob(ok, tipo, calidad); });
  }

  async function preparar(archivo) {
    if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) {
      throw new Error('Esa no es una foto JPG, PNG o WebP. Elige otra.');
    }
    var bmp;
    try {
      bmp = await createImageBitmap(archivo);
    } catch (e) {
      throw new Error('No se pudo abrir esa foto. Puede estar dañada; prueba con otra.');
    }
    var escala = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
    var ancho = Math.round(bmp.width * escala);
    var alto = Math.round(bmp.height * escala);

    // Si ya es una WebP razonable, se sube tal cual: pasarla otra vez por el
    // compresor solo le quitaría calidad.
    var blob = archivo;
    if (!(archivo.type === 'image/webp' && escala === 1 && archivo.size <= 2 * 1024 * 1024)) {
      var canvas = document.createElement('canvas');
      canvas.width = ancho;
      canvas.height = alto;
      canvas.getContext('2d').drawImage(bmp, 0, 0, ancho, alto);
      blob = await aBlob(canvas, 'image/webp', 0.85);
      // Un navegador sin soporte devuelve PNG: vale, pero puede pesar mucho.
      if (!blob) throw new Error('No se pudo preparar la foto. Prueba con otra.');
      if (blob.size > maxMb * 1024 * 1024 && blob.type === 'image/webp') blob = await aBlob(canvas, 'image/webp', 0.7);
    }
    if (bmp.close) bmp.close();
    if (blob.size > maxMb * 1024 * 1024) {
      throw new Error('La foto pesa demasiado (' + pesoBonito(blob.size) + '; máximo ' + maxMb + ' MB). Prueba con una más pequeña.');
    }
    return { blob: blob, ancho: ancho, alto: alto, original: archivo.size };
  }

  /* ------------------------------ una tarjeta ------------------------------ */
  function crearTarjeta(f) {
    var el = env.el;
    var caja = el('article', 'foto');
    var marco = el('div', 'foto-marco');
    var img = document.createElement('img');
    img.alt = f.alt || 'Foto de la web';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = f.vista;
    marco.appendChild(img);
    var insignia = el('span', 'insignia', '✓ Cambiada');
    marco.appendChild(insignia);
    var aviso = el('div', 'foto-sobre', '');
    aviso.hidden = true;
    marco.appendChild(aviso);
    caja.appendChild(marco);

    var cuerpo = el('div', 'foto-cuerpo');
    var titulo = el('h3', 'foto-titulo', f.alt || f.nombre);
    titulo.title = f.nombre;
    cuerpo.appendChild(titulo);

    var donde = el('p', 'foto-donde', 'Se ve en: ' + f.usos.map(function (u) { return u.nombre; }).join(' · '));
    cuerpo.appendChild(donde);
    if (f.rol === 'hover') cuerpo.appendChild(el('p', 'foto-nota', 'Es la que aparece al pasar el ratón por encima.'));
    if (f.rol === 'otro') cuerpo.appendChild(el('p', 'foto-nota', 'Imagen de apoyo (por ejemplo, la que se ve mientras carga el vídeo).'));

    var estado = el('p', 'estado');
    estado.setAttribute('aria-live', 'polite');

    var acciones = el('div', 'foto-acciones');
    var elegir = el('button', 'boton', 'Cambiar foto');
    elegir.type = 'button';
    var restaurar = el('button', 'boton boton-suave', 'Volver a la original');
    restaurar.type = 'button';
    var confirmar = el('button', 'boton', 'Usar esta foto');
    confirmar.type = 'button';
    var cancelar = el('button', 'boton boton-suave', 'Cancelar');
    cancelar.type = 'button';
    var entrada = document.createElement('input');
    entrada.type = 'file';
    entrada.accept = 'image/jpeg,image/png,image/webp';
    entrada.hidden = true;

    cuerpo.appendChild(estado);
    acciones.appendChild(elegir);
    acciones.appendChild(restaurar);
    acciones.appendChild(confirmar);
    acciones.appendChild(cancelar);
    cuerpo.appendChild(acciones);
    cuerpo.appendChild(entrada);

    if (f.altClave) {
      var editarAlt = el('button', 'enlace', 'Editar la descripción de esta foto');
      editarAlt.type = 'button';
      editarAlt.addEventListener('click', function () { env.irATexto(f.altClave); });
      cuerpo.appendChild(editarAlt);
    }
    caja.appendChild(cuerpo);

    var pendiente = null; // { blob, url }
    var ocupada = false;

    function pintar() {
      var hayVista = pendiente !== null;
      insignia.hidden = !f.cambiada || hayVista;
      restaurar.hidden = !f.cambiada || hayVista || ocupada;
      elegir.hidden = hayVista || ocupada;
      confirmar.hidden = !hayVista;
      cancelar.hidden = !hayVista;
      confirmar.disabled = ocupada;
      cancelar.disabled = ocupada;
      caja.classList.toggle('cambiada', f.cambiada);
      caja.classList.toggle('con-vista', hayVista);
      caja.classList.toggle('ocupada', ocupada);
      aviso.hidden = !hayVista;
      aviso.textContent = hayVista ? 'Así quedaría' : '';
    }

    function soltarVista() {
      if (pendiente) URL.revokeObjectURL(pendiente.url);
      pendiente = null;
      img.src = f.vista;
    }

    async function recibir(archivo) {
      if (!archivo || ocupada) return;
      estado.className = 'estado';
      estado.textContent = 'Preparando la foto…';
      try {
        var p = await preparar(archivo);
        // La forma de la foto ACTUAL, medida antes de enseñar la nueva.
        var anterior = { w: img.naturalWidth, h: img.naturalHeight };
        if (pendiente) { URL.revokeObjectURL(pendiente.url); anterior = { w: 0, h: 0 }; }
        pendiente = { blob: p.blob, url: URL.createObjectURL(p.blob) };
        img.src = pendiente.url;

        var texto = p.ancho + '×' + p.alto + ' px · ' + pesoBonito(p.blob.size);
        if (archivo.size > p.blob.size * 1.3) texto += ' (la original pesaba ' + pesoBonito(archivo.size) + ')';
        estado.textContent = texto + '. Mira cómo queda y confirma.';
        // Si la forma cambia mucho, la web la recortará para que encaje.
        if (anterior.w && anterior.h) {
          var rel = (p.ancho / p.alto) / (anterior.w / anterior.h);
          if (rel > 1.15 || rel < 0.87) {
            estado.textContent += rel > 1
              ? ' Ojo: esta foto es más ancha que la actual; la web puede recortarla por los lados.'
              : ' Ojo: esta foto es más alta que la actual; la web puede recortarla por arriba y por abajo.';
          }
        }
        pintar();
      } catch (e) {
        soltarVista();
        pendiente = null;
        estado.className = 'estado mal';
        estado.textContent = e.message;
        pintar();
      }
    }

    elegir.addEventListener('click', function () { entrada.click(); });
    entrada.addEventListener('change', function () {
      var a = entrada.files && entrada.files[0];
      entrada.value = '';
      recibir(a);
    });

    // Arrastrar una foto encima de la tarjeta.
    ['dragenter', 'dragover'].forEach(function (n) {
      caja.addEventListener(n, function (e) { e.preventDefault(); caja.classList.add('soltar'); });
    });
    ['dragleave', 'drop'].forEach(function (n) {
      caja.addEventListener(n, function (e) { e.preventDefault(); caja.classList.remove('soltar'); });
    });
    caja.addEventListener('drop', function (e) {
      var a = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (a) recibir(a);
    });

    cancelar.addEventListener('click', function () {
      soltarVista();
      estado.textContent = '';
      pintar();
    });

    confirmar.addEventListener('click', async function () {
      if (!pendiente || ocupada) return;
      ocupada = true;
      estado.className = 'estado';
      estado.textContent = 'Subiendo la foto…';
      pintar();
      try {
        var r = await env.api('PUT', '/medios?ruta=' + encodeURIComponent(f.ruta), pendiente.blob);
        URL.revokeObjectURL(pendiente.url);
        pendiente = null;
        f.cambiada = true;
        f.vista = r.vista;
        img.src = f.vista;
        estado.className = 'estado ok';
        estado.textContent = 'Listo ✓ La foto nueva ya se ve en la web.';
      } catch (e) {
        estado.className = 'estado mal';
        estado.textContent = e.status === 401
          ? 'La sesión caducó. Recarga la página y vuelve a entrar.'
          : e.message;
      } finally {
        ocupada = false;
        pintar();
        actualizarResumen();
      }
    });

    restaurar.addEventListener('click', async function () {
      if (!window.confirm('¿Volver a la foto original de la web? La que subiste se quita.')) return;
      ocupada = true;
      estado.className = 'estado';
      estado.textContent = 'Volviendo a la original…';
      pintar();
      try {
        var r = await env.api('DELETE', '/medios?ruta=' + encodeURIComponent(f.ruta));
        f.cambiada = false;
        f.vista = r.vista;
        img.src = f.vista;
        estado.className = 'estado ok';
        estado.textContent = 'Hecho ✓ Vuelve a verse la foto original.';
      } catch (e) {
        estado.className = 'estado mal';
        estado.textContent = e.message;
      } finally {
        ocupada = false;
        pintar();
        actualizarResumen();
      }
    });

    pintar();
    return caja;
  }

  /* ------------------------------ la lista ------------------------------ */
  function visibles() {
    var q = filtro.texto.trim().toLowerCase();
    return fotos.filter(function (f) {
      if (filtro.pagina && !f.usos.some(function (u) { return u.pagina === filtro.pagina; })) return false;
      if (filtro.cambiadas && !f.cambiada) return false;
      if (q && (f.alt + ' ' + f.nombre + ' ' + f.usos.map(function (u) { return u.nombre; }).join(' ')).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }

  function actualizarResumen() {
    var n = fotos.filter(function (f) { return f.cambiada; }).length;
    env.$('resumen-fotos').textContent = fotos.length + ' fotos en la web' +
      (n ? ' · ' + n + (n === 1 ? ' cambiada por ti' : ' cambiadas por ti') : '') + '.';
  }

  function pintar() {
    var lista = env.$('lista-fotos');
    lista.replaceChildren();
    var v = visibles();
    if (v.length === 0) {
      lista.appendChild(env.el('p', 'suave vacio', 'No hay fotos con ese filtro.'));
      return;
    }
    v.forEach(function (f) { lista.appendChild(crearTarjeta(f)); });
  }

  function pintarFiltros() {
    var cont = env.$('filtro-fotos-paginas');
    cont.replaceChildren();
    PAGINAS.forEach(function (p) {
      var b = env.el('button', 'chip' + (filtro.pagina === p[0] ? ' activo' : ''), p[1]);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(filtro.pagina === p[0]));
      b.addEventListener('click', function () { filtro.pagina = p[0]; pintarFiltros(); pintar(); });
      cont.appendChild(b);
    });
  }

  async function cargar() {
    var aviso = env.$('aviso-fotos');
    aviso.hidden = true;
    env.$('lista-fotos').replaceChildren(env.el('p', 'suave vacio', 'Cargando las fotos…'));
    try {
      var d = await env.api('GET', '/medios');
      fotos = d.fotos;
      maxMb = d.maxMb || 8;
      if (d.aviso) { aviso.textContent = d.aviso; aviso.hidden = false; }
      actualizarResumen();
      pintarFiltros();
      pintar();
    } catch (e) {
      fotos = [];
      env.$('lista-fotos').replaceChildren();
      aviso.textContent = e.message;
      aviso.hidden = false;
    }
  }

  function iniciar(entorno) {
    env = entorno;
    var t;
    env.$('buscar-fotos').addEventListener('input', function (e) {
      clearTimeout(t);
      var v = e.target.value;
      t = setTimeout(function () { filtro.texto = v; pintar(); }, 200);
    });
    env.$('solo-cambiadas').addEventListener('change', function (e) {
      filtro.cambiadas = e.target.checked;
      pintar();
    });
  }

  window.Fotos = { iniciar: iniciar, cargar: cargar };
})();
