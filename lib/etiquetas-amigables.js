/* Traduce una clave de contenido ('ricky.split-1-mis-origenes.span-2') a algo
   legible para quien edita en el editor visual, sin tocar el dato real.

   La sección (el texto antes del último tramo) ya sale legible desde el
   propio dato (`seccion`, en data/contenido.json / Supabase): es el
   comentario HTML que ya existía en la plantilla ("destino-roques ·
   DEPORTES EN ROQUES"). Aquí solo se traduce el ÚLTIMO tramo —la etiqueta
   HTML original, o el nombre del campo en preguntas/precios/tours— a una
   palabra que diga qué tipo de texto es, y se quita el número de
   desambiguación (`-2`) si lo hay. Lo que no está en el mapa se muestra tal
   cual: no hace falta una lista exhaustiva para que sea útil. */
'use strict';

const NOMBRES = {
  h1: 'Título principal',
  h2: 'Subtítulo',
  h3: 'Encabezado',
  h4: 'Encabezado pequeño',
  h5: 'Encabezado pequeño',
  p: 'Párrafo',
  span: 'Texto destacado',
  div: 'Texto',
  li: 'Ítem de lista',
  a: 'Enlace',
  button: 'Botón',
  blockquote: 'Cita',
  strong: 'Texto en negrita',
  em: 'Texto en cursiva',
  summary: 'Resumen',
  small: 'Texto pequeño',
  pregunta: 'Pregunta (FAQ)',
  respuesta: 'Respuesta (FAQ)',
  precio: 'Precio',
  'precio-nota': 'Nota del precio',
  'precio-eur': 'Precio en euros',
  euros: 'Precio en euros',
  dato: 'Dato',
  valor: 'Valor',
  tema: 'Tema',
  nota: 'Nota',
  'img-alt': 'Texto alternativo de imagen',
  'a-title': 'Título de enlace (al pasar el mouse)',
  'a-aria-label': 'Descripción accesible del enlace',
  'button-aria-label': 'Descripción accesible del botón',
  titulo: 'Título (SEO, pestaña del navegador)',
  descripcion: 'Descripción (SEO, buscadores)',
  og_titulo: 'Título al compartir en redes',
  og_desc: 'Descripción al compartir en redes'
};

function ultimoTramo(clave) {
  const partes = clave.split('.');
  return partes[partes.length - 1].replace(/-\d+$/, '');
}

function campoLegible(clave) {
  return NOMBRES[ultimoTramo(clave)] || ultimoTramo(clave);
}

/* "destino-roques · DEPORTES EN ROQUES" -> "DEPORTES EN ROQUES" */
function seccionLegible(seccion) {
  if (!seccion) return '';
  const i = seccion.indexOf('·');
  return i === -1 ? seccion : seccion.slice(i + 1).trim();
}

const NOMBRES_PAGINA = {
  index: 'Inicio',
  destinos: 'Destinos',
  'destino-roques': 'Los Roques',
  'destino-choroni': 'Choroní',
  'destino-coche': 'Isla de Coche',
  'destino-margarita': 'Margarita',
  'destino-caracas': 'Caracas',
  'destino-canaima': 'Canaima',
  ricky: 'Sobre Ricky',
  tripulacion: 'Tripulación',
  tienda: 'Tienda'
};

function nombrePagina(clave) {
  return NOMBRES_PAGINA[clave] || clave;
}

module.exports = { campoLegible, seccionLegible, nombrePagina };
