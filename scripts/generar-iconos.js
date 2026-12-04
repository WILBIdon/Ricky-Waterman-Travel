/* Genera assets/css/iconos.css: los iconos que usa la web, sin cargar la librería
   entera de Font Awesome (400 KB de JavaScript desde un servidor de terceros).

     node scripts/generar-iconos.js <carpeta de @fortawesome/fontawesome-free>

   Cada icono sale como máscara CSS: se pinta con el color del texto
   (currentColor) igual que antes, no necesita JavaScript y no llama a nadie.
   Las plantillas siguen escribiendo <i class="fa-solid fa-arrow-right"></i>.

   Para añadir un icono: ponerlo en la lista de abajo y volver a ejecutar. Los
   nombres son los de https://fontawesome.com/search?o=r&m=free (versión Free).

   Iconos: Font Awesome Free 6.4.0 by @fontawesome — https://fontawesome.com
   Licencia: https://fontawesome.com/license/free (iconos CC BY 4.0). */
'use strict';
const fs = require('fs');
const path = require('path');

const SOLID = ['arrow-right', 'arrow-down', 'circle-info', 'water', 'utensils', 'user', 'person-swimming',
  'people-group', 'glasses', 'fire', 'bed', 'globe', 'xmark', 'wind', 'water-ladder', 'plane-departure', 'bars'];
const BRANDS = ['whatsapp', 'youtube', 'instagram', 'facebook-f'];

const carpeta = process.argv[2];
if (!carpeta) { console.error('Uso: node scripts/generar-iconos.js <carpeta de fontawesome-free>'); process.exit(1); }

function mascara(tipo, nombre) {
  const svg = fs.readFileSync(path.join(carpeta, 'svgs', tipo, nombre + '.svg'), 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim();
  // Solo se escapa lo imprescindible dentro de url("..."): el SVG usa comillas simples.
  const uri = 'data:image/svg+xml,' + svg.replace(/"/g, "'").replace(/%/g, '%25').replace(/#/g, '%23')
    .replace(/</g, '%3C').replace(/>/g, '%3E');
  const v = 'url("' + uri + '")';
  return '.fa-' + nombre + '{-webkit-mask-image:' + v + ';mask-image:' + v + '}';
}

const reglas = [];
reglas.push('/* Iconos de la web. GENERADO por scripts/generar-iconos.js; no editar a mano.');
reglas.push('   Font Awesome Free 6.4.0 by @fontawesome — https://fontawesome.com');
reglas.push('   Licencia: https://fontawesome.com/license/free (iconos CC BY 4.0) */');
reglas.push('.fa-solid,.fa-brands{display:inline-block;width:1em;height:1em;vertical-align:-0.125em;background-color:currentColor;' +
  '-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:center;mask-position:center;' +
  '-webkit-mask-size:contain;mask-size:contain;flex:none}');
SOLID.forEach(function (n) { reglas.push(mascara('solid', n)); });
BRANDS.forEach(function (n) { reglas.push(mascara('brands', n)); });
fs.writeFileSync(path.join(__dirname, '..', 'assets', 'css', 'iconos.css'), reglas.join('\n') + '\n');
console.log('assets/css/iconos.css: ' + (SOLID.length + BRANDS.length) + ' iconos');
