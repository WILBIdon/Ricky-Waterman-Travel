/* Comprueba la seguridad del servidor arrancándolo de verdad (puerto libre, sin
   Supabase real):

     node scripts/probar-seguridad.js

   Mira: cabeceras de seguridad en todo tipo de respuesta, HSTS solo por https,
   que el panel conserve su política más estricta, que el CMS antiguo (/api/*) y
   las subidas ya no existan, que no se pueda leer código ni secretos por la web
   (incluidos intentos con %2F, .. y mayúsculas) y que un JSON roto no filtre
   rutas internas. Termina con código 1 si algo falla. */
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const net = require('net');

let bien = 0, mal = 0;
function ok(nombre, cond, detalle) {
  if (cond) { bien++; return; }
  mal++; console.log('  ✗ ' + nombre + (detalle !== undefined ? '  → ' + JSON.stringify(detalle).slice(0, 300) : ''));
}

function puertoLibre() {
  return new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
}

(async () => {
  const puerto = await puertoLibre();
  const env = Object.assign({}, process.env, {
    PORT: String(puerto),
    SUPABASE_URL: 'https://proyecto-de-prueba.supabase.co',
    SUPABASE_SERVICE_KEY: 'sb_secret_PRUEBA_no_real',
    SUPABASE_ANON_KEY: 'sb_publishable_PRUEBA_no_real',
    ADMIN_EMAILS: 'ricky@example.com',
    ADMIN_TOKEN: 'x'.repeat(40) // aunque alguien la ponga, el CMS antiguo ya no existe
  });
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: env, stdio: 'ignore' });
  const B = 'http://127.0.0.1:' + puerto;
  for (let i = 0; i < 40; i++) {
    try { await fetch(B + '/robots.txt'); break; } catch (e) { await new Promise((r) => setTimeout(r, 250)); }
  }
  async function get(ruta, cab, opc) {
    const r = await fetch(B + ruta, Object.assign({ headers: cab || {}, redirect: 'manual' }, opc || {}));
    const texto = await r.text();
    return { estado: r.status, cab: r.headers, texto: texto };
  }

  try {
    // ---- cabeceras en todo tipo de respuesta ----
    const rutas = ['/', '/de/', '/en/destinos.html', '/ricky.html', '/tienda.html', '/no-existe', '/de/no-existe', '/assets/css/styles.css', '/sitemap.xml', '/robots.txt', '/llms.txt', '/assets/fonts/inter-latin.woff2'];
    for (const ruta of rutas) {
      const r = await get(ruta);
      const c = r.cab;
      ok(ruta + ': CSP', /default-src 'self'/.test(c.get('content-security-policy') || ''), c.get('content-security-policy'));
      ok(ruta + ': nosniff', c.get('x-content-type-options') === 'nosniff');
      ok(ruta + ': anti-marcos', c.get('x-frame-options') === 'SAMEORIGIN' && /frame-ancestors 'self'/.test(c.get('content-security-policy') || ''));
      ok(ruta + ': Referrer-Policy', c.get('referrer-policy') === 'strict-origin-when-cross-origin');
      ok(ruta + ': Permissions-Policy cierra cámara, micrófono y ubicación', /camera=\(\)/.test(c.get('permissions-policy') || '') && /microphone=\(\)/.test(c.get('permissions-policy') || '') && /geolocation=\(\)/.test(c.get('permissions-policy') || ''));
      ok(ruta + ': COOP', c.get('cross-origin-opener-policy') === 'same-origin');
      ok(ruta + ': no dice que es Express', !c.get('x-powered-by'));
      ok(ruta + ': sin HSTS por http', !c.get('strict-transport-security'));
    }
    const csp = (await get('/')).cab.get('content-security-policy');
    ok('CSP: fotos de Supabase permitidas', /img-src [^;]*https:\/\/proyecto-de-prueba\.supabase\.co/.test(csp), csp);
    ok('CSP: sin scripts de terceros ni objetos ni marcos', !/script-src[^;]*https?:/.test(csp) && /object-src 'none'/.test(csp) && /frame-src 'none'/.test(csp) && /base-uri 'self'/.test(csp));
    ok('CSP: sin comodín *', !/\*/.test(csp));
    ok('CSP: sin upgrade-insecure-requests por http (rompería local)', !/upgrade-insecure/.test(csp));

    // ---- por https (el proxy de Railway manda X-Forwarded-Proto) ----
    const h = await get('/', { 'X-Forwarded-Proto': 'https' });
    ok('por https: HSTS de un año', /max-age=31536000/.test(h.cab.get('strict-transport-security') || ''), h.cab.get('strict-transport-security'));
    ok('por https: upgrade-insecure-requests', /upgrade-insecure-requests/.test(h.cab.get('content-security-policy') || ''));

    // ---- el panel conserva su política estricta ----
    const a = await get('/admin');
    ok('panel: CSP más estricta (default-src none)', /default-src 'none'/.test(a.cab.get('content-security-policy') || ''), a.cab.get('content-security-policy'));
    ok('panel: no se puede enmarcar (DENY)', a.cab.get('x-frame-options') === 'DENY');
    ok('panel: no se guarda en caché', /no-store/.test(a.cab.get('cache-control') || ''));
    ok('panel: sin sesión no hay datos (401)', (await get('/admin/api/contenido')).estado === 401);

    // ---- el CMS antiguo ya no existe ----
    for (const ruta of ['/api/cms', '/api/status', '/api/backups', '/api/upload', '/api/backups/restore']) {
      for (const metodo of ['GET', 'POST']) {
        const r = await get(ruta, { 'x-admin-token': 'x'.repeat(40), 'Content-Type': 'application/json' }, { method: metodo, body: metodo === 'POST' ? '{}' : undefined });
        ok(metodo + ' ' + ruta + ' → 404 aunque se mande una clave', r.estado === 404, r.estado);
      }
    }
    ok('/uploads ya no se sirve', (await get('/uploads/chorini.jpg')).estado === 404);

    // ---- no se leen código, secretos ni datos por la web ----
    const prohibidos = ['/server.js', '/package.json', '/package-lock.json', '/Dockerfile', '/.env', '/.env.ejemplo', '/.git/config', '/.git/HEAD', '/lib/admin.js', '/lib/traducir.js', '/render.js', '/data/contenido.json', '/data/cms_db.json', '/scripts/probar-seguridad.js', '/node_modules/express/package.json', '/PROGRESO.md', '/admin/app.js.map', '/views/base.njk', '/contenido-paginas.json', '/supabase/01-esquema.sql',
      '/%2e%2e/server.js', '/..%2fserver.js', '/assets/..%2fserver.js', '/assets/..%2fpackage.json', '/assets/..%2flib%2fadmin.js', '/assets/..%2f..%2fserver.js', '/assets/css/..%2f..%2fserver.js', '/de/..%2fserver.js', '/en/..%2flib%2fadmin.js', '/es/..%2fpackage.json', '/de/..%2fdata%2fcontenido.json', '/assets//..%2fserver.js', '/assets%2f..%2fserver.js', '/assets/..%5cserver.js', '/assets/%2e%2e%2fserver.js', '/assets/../server.js', '/assets/%2e%2e/server.js', '/assets/..%2fserver.js', '/%2Fserver.js', '/lib%2Fadmin.js', '/data%2Fcontenido.json', '/SERVER.JS', '/server.js%00.png', '/server.js/.', '/.%65nv'];
    for (const ruta of prohibidos) {
      const r = await get(ruta);
      ok('no se puede leer ' + ruta, r.estado === 404 || r.estado === 400 || r.estado === 301, r.estado);
      ok('  …ni se filtra código en ' + ruta, !/require\(|express\(\)|SUPABASE_SERVICE_KEY|"dependencies"/.test(r.texto));
    }
    ok('un archivo público de verdad sí sale (robots.txt)', (await get('/robots.txt')).estado === 200);
    ok('las fuentes propias salen', (await get('/assets/fonts/inter-latin.woff2')).estado === 200);

    // ---- un JSON roto no filtra nada interno ----
    const j = await get('/admin/api/login', { 'Content-Type': 'application/json', 'X-Admin': '1' }, { method: 'POST', body: '{"email":' });
    ok('JSON roto → 400 sin rastro interno', j.estado === 400 && !/at |node_modules|\.js:|SyntaxError/.test(j.texto), j.texto.slice(0, 120));
    ok('cuerpo enorme → rechazado (413)', (await get('/admin/api/login', { 'Content-Type': 'application/json', 'X-Admin': '1' }, { method: 'POST', body: JSON.stringify({ email: 'a'.repeat(3 * 1024 * 1024) }) })).estado === 413);

    // ---- métodos raros ----
    const t = await get('/', {}, { method: 'TRACE' }).catch(() => ({ estado: 0 }));
    ok('TRACE no se acepta', t.estado !== 200, t.estado);
    const p = await get('/', {}, { method: 'POST', body: 'x' });
    ok('POST a una página no hace nada raro', p.estado === 404 || p.estado === 405, p.estado);
  } finally {
    srv.kill();
  }

  console.log('Seguridad: ' + bien + ' bien, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
