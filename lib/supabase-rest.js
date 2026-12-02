/* Llamadas a la API REST de Supabase (PostgREST), sin dependencias.

   Existe por dos motivos que no son obvios:

   1. **Supabase corta en 1.000 filas.** Es el ajuste `max_rows`, y su valor por
      defecto. Una petición normal devuelve 1.000 filas y *no avisa* de que hay
      más. Hoy hay 565 claves, así que no se nota; cuando se pasen de 1.000, el
      script de siembra creería que las filas que no ve no existen y pisaría las
      traducciones ya escritas. `leerTodas` pagina con la cabecera Range hasta
      agotar la tabla.

   2. **Un fetch sin plazo puede quedarse colgado para siempre.** Si eso pasa
      durante un refresco, la bandera de "hay una carga en vuelo" nunca se baja
      y el contenido no se vuelve a refrescar en toda la vida del proceso.
      Todas las peticiones llevan plazo. */
'use strict';

const PLAZO_MS = 10000;
const POR_PAGINA = 1000;

/* Supabase tiene dos generaciones de claves y se envían distinto:

   - Antiguas (`anon` y `service_role`): son JWT, empiezan por "eyJ". Van en
     `apikey` Y en `Authorization: Bearer`. Se retiran a finales de 2026.
   - Nuevas (`sb_publishable_…` y `sb_secret_…`): NO son JWT. Van SOLO en
     `apikey`. Si se mandan como Bearer, la pasarela intenta validarlas como
     JWT y falla con 401. Documentación: supabase.com/docs/guides/api/api-keys

   Se detecta por el prefijo para que funcionen las dos. */
function tipoDeClave(clave) {
  if (/^sb_(publishable|secret)_/.test(clave)) return 'nueva';
  if (/^eyJ/.test(clave)) return 'antigua';
  return 'desconocida';
}

function cabeceras(clave, extra) {
  const base = { apikey: clave, Accept: 'application/json' };
  if (tipoDeClave(clave) === 'antigua') base.Authorization = 'Bearer ' + clave;
  return Object.assign(base, extra || {});
}

/* fetch con plazo. Sin esto, una conexión que se queda a medias cuelga el
   refresco indefinidamente. */
async function pedir(url, opciones) {
  const o = opciones || {};
  const res = await fetch(url, {
    method: o.method || 'GET',
    headers: o.headers,
    body: o.body,
    signal: AbortSignal.timeout(o.plazo || PLAZO_MS)
  });
  return res;
}

/* Lee una tabla entera, paginando. `recurso` es la parte después de /rest/v1/,
   por ejemplo 'contenido?select=clave,es'. */
async function leerTodas(urlBase, clave, recurso) {
  const base = urlBase.replace(/\/$/, '') + '/rest/v1/' + recurso;
  const filas = [];
  let desde = 0;

  for (;;) {
    const hasta = desde + POR_PAGINA - 1;
    const res = await pedir(base, {
      headers: cabeceras(clave, { Range: desde + '-' + hasta, 'Range-Unit': 'items' })
    });
    if (!res.ok && res.status !== 206) {
      const texto = await res.text();
      const err = new Error('Supabase respondió ' + res.status + (texto ? ': ' + texto.slice(0, 300) : ''));
      err.status = res.status;
      err.cuerpo = texto;
      throw err;
    }
    const pagina = await res.json();
    if (!Array.isArray(pagina)) {
      throw new Error('Supabase devolvió algo que no es una lista de filas');
    }
    filas.push.apply(filas, pagina);

    // Content-Range viene como "0-999/1234". El total puede ser "*" si no se
    // pidió la cuenta exacta; en ese caso se para cuando una página viene corta.
    const rango = res.headers.get('content-range') || '';
    const total = Number((rango.split('/')[1] || '').trim());
    if (pagina.length < POR_PAGINA) break;
    if (Number.isFinite(total) && filas.length >= total) break;
    desde += POR_PAGINA;

    // Red de seguridad: si el servidor ignorara Range, esto evita un bucle
    // infinito pidiendo siempre la misma página.
    if (desde > 200000) {
      throw new Error('Demasiadas páginas: el servidor parece ignorar la cabecera Range');
    }
  }
  return filas;
}

/* Inserta o actualiza filas (upsert por la clave primaria). Con
   `merge-duplicates` solo se tocan las columnas que vienen en la fila: editar
   solo el alemán no pisa un español que otra pestaña acabe de guardar.
   `recurso` es la tabla y `conflicto` su columna única, p.ej. 'contenido', 'clave'.
   Un PATCH no sirve aquí: si la fila aún no existe en la base, no toca nada
   y responde 2xx, y la edición se perdería sin avisar. */
async function subirFilas(urlBase, clave, recurso, conflicto, filas) {
  const url = urlBase.replace(/\/$/, '') + '/rest/v1/' + recurso + '?on_conflict=' + conflicto;
  const res = await pedir(url, {
    method: 'POST',
    headers: cabeceras(clave, {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal'
    }),
    body: JSON.stringify(filas),
    plazo: 20000
  });
  if (!res.ok) {
    const texto = await res.text();
    const err = new Error('Supabase respondió ' + res.status + (texto ? ': ' + texto.slice(0, 300) : ''));
    err.status = res.status;
    err.cuerpo = texto;
    throw err;
  }
}

module.exports = {
  cabeceras: cabeceras,
  tipoDeClave: tipoDeClave,
  pedir: pedir,
  leerTodas: leerTodas,
  subirFilas: subirFilas,
  PLAZO_MS: PLAZO_MS
};
