/* Cabeceras de seguridad de TODAS las respuestas públicas (paso 5 del plan).

   Qué protege cada una, en cristiano:
     - Content-Security-Policy: el navegador solo carga lo que la web declara
       (sus propios archivos, las fotos de Supabase). Si alguien lograra colar
       código de otro sitio en una página, no se ejecuta. También prohíbe que
       otra web meta esta en un marco (anti-"clickjacking") y fija la base.
       Se permiten estilos y scripts "en línea" porque la web los usa (menú,
       idiomas, tienda): no es lo más estricto posible, pero sí corta lo
       importante (scripts de terceros, objetos, marcos, formularios ajenos).
     - Strict-Transport-Security: una vez que alguien entró por https, su
       navegador se niega a volver por http. Solo se manda cuando la visita ya
       llegó por https (en local no hay https).
     - X-Content-Type-Options: el navegador no "adivina" qué es un archivo.
     - Referrer-Policy: al salir hacia WhatsApp o Instagram solo se manda el dominio.
     - Permissions-Policy: la web no puede pedir cámara, micrófono ni ubicación.
     - Cross-Origin-Opener-Policy: aísla la pestaña de las ventanas de otros sitios.

   El panel (/admin) pone después su propia política, mucho más estricta, y
   sustituye a esta. */
'use strict';

function origenSupabase() {
  try { return new URL((process.env.SUPABASE_URL || '').trim()).origin; } catch (e) { return ''; }
}

function politicaCsp(https) {
  const sb = origenSupabase();
  const conSb = sb ? ' ' + sb : '';
  const reglas = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:" + conSb,
    "media-src 'self'" + conSb,
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'"
  ];
  if (https) reglas.push('upgrade-insecure-requests');
  return reglas.join('; ');
}

function cabeceras(req, res, next) {
  res.set({
    'Content-Security-Policy': politicaCsp(req.secure),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    'Cross-Origin-Opener-Policy': 'same-origin'
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
}

module.exports = { cabeceras, politicaCsp };
