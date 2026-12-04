/* Zip mínimo, sin dependencias: lo justo para los respaldos (crear uno en
   memoria y leerlo de vuelta al restaurar). Formato estándar: se abre con
   cualquier programa (Windows, Mac, Linux, Drive).

   Al leer se desconfía de todo lo que trae el archivo: nombres con "..", rutas
   absolutas, tamaños que no cuadran, comprobación CRC y un tope de tamaño
   descomprimido (un zip malicioso podría ocupar gigas desde unos pocos KB). */
'use strict';
const zlib = require('zlib');

const MAX_TOTAL = 400 * 1024 * 1024;

function dosFecha(f) {
  const hora = (f.getUTCHours() << 11) | (f.getUTCMinutes() << 5) | (f.getUTCSeconds() >> 1);
  const dia = (Math.max(f.getUTCFullYear(), 1980) - 1980) << 9 | ((f.getUTCMonth() + 1) << 5) | f.getUTCDate();
  return { hora: hora, dia: dia };
}

/* entradas: [{ nombre: 'carpeta/archivo.txt', datos: Buffer|string }] → Buffer */
function crearZip(entradas, fecha) {
  const f = dosFecha(fecha || new Date());
  const locales = [], centrales = [];
  let desplazamiento = 0;
  entradas.forEach(function (e) {
    const nombre = Buffer.from(e.nombre, 'utf8');
    const datos = Buffer.isBuffer(e.datos) ? e.datos : Buffer.from(String(e.datos), 'utf8');
    const crc = zlib.crc32(datos);
    let comprimido = zlib.deflateRawSync(datos, { level: 9 });
    let metodo = 8;
    if (comprimido.length >= datos.length) { comprimido = datos; metodo = 0; }

    const cl = Buffer.alloc(30);
    cl.writeUInt32LE(0x04034b50, 0); cl.writeUInt16LE(20, 4); cl.writeUInt16LE(0x0800, 6); cl.writeUInt16LE(metodo, 8);
    cl.writeUInt16LE(f.hora, 10); cl.writeUInt16LE(f.dia, 12); cl.writeUInt32LE(crc, 14);
    cl.writeUInt32LE(comprimido.length, 18); cl.writeUInt32LE(datos.length, 22);
    cl.writeUInt16LE(nombre.length, 26); cl.writeUInt16LE(0, 28);
    locales.push(cl, nombre, comprimido);

    const cc = Buffer.alloc(46);
    cc.writeUInt32LE(0x02014b50, 0); cc.writeUInt16LE(20, 4); cc.writeUInt16LE(20, 6); cc.writeUInt16LE(0x0800, 8); cc.writeUInt16LE(metodo, 10);
    cc.writeUInt16LE(f.hora, 12); cc.writeUInt16LE(f.dia, 14); cc.writeUInt32LE(crc, 16);
    cc.writeUInt32LE(comprimido.length, 20); cc.writeUInt32LE(datos.length, 24);
    cc.writeUInt16LE(nombre.length, 28); cc.writeUInt32LE(desplazamiento, 42);
    centrales.push(cc, nombre);
    desplazamiento += 30 + nombre.length + comprimido.length;
  });
  const tamCentral = centrales.reduce(function (n, b) { return n + b.length; }, 0);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(entradas.length, 8); fin.writeUInt16LE(entradas.length, 10);
  fin.writeUInt32LE(tamCentral, 12); fin.writeUInt32LE(desplazamiento, 16);
  return Buffer.concat(locales.concat(centrales, [fin]));
}

function nombreSeguro(n) {
  return n.length > 0 && n.length < 400 && !/^[\\/]/.test(n) && !/(^|[\\/])\.\.([\\/]|$)/.test(n) && n.indexOf('\0') === -1 && !/^[A-Za-z]:/.test(n);
}

/* Buffer → [{ nombre, datos: Buffer }]. Lanza Error con mensaje claro si el zip está roto o es sospechoso. */
function leerZip(buf) {
  let fin = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { fin = i; break; }
  }
  if (fin < 0) throw new Error('No parece un archivo zip (o está cortado).');
  const total = buf.readUInt16LE(fin + 10);
  let pos = buf.readUInt32LE(fin + 16);
  const salida = [];
  let acumulado = 0;
  for (let n = 0; n < total; n++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) throw new Error('El zip está dañado (directorio central).');
    const metodo = buf.readUInt16LE(pos + 10);
    const crc = buf.readUInt32LE(pos + 16);
    const tamComp = buf.readUInt32LE(pos + 20);
    const tam = buf.readUInt32LE(pos + 24);
    const lNombre = buf.readUInt16LE(pos + 28), lExtra = buf.readUInt16LE(pos + 30), lCom = buf.readUInt16LE(pos + 32);
    const local = buf.readUInt32LE(pos + 42);
    const nombre = buf.toString('utf8', pos + 46, pos + 46 + lNombre);
    pos += 46 + lNombre + lExtra + lCom;
    if (!nombreSeguro(nombre)) throw new Error('El zip trae un nombre de archivo no permitido: ' + nombre.slice(0, 60));
    if (nombre.endsWith('/')) continue;
    acumulado += tam;
    if (acumulado > MAX_TOTAL || tam > MAX_TOTAL) throw new Error('El zip descomprimido es demasiado grande.');
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) throw new Error('El zip está dañado (cabecera de ' + nombre + ').');
    const inicio = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    if (inicio + tamComp > buf.length) throw new Error('El zip está cortado (' + nombre + ').');
    const crudo = buf.subarray(inicio, inicio + tamComp);
    let datos;
    if (metodo === 0) datos = Buffer.from(crudo);
    else if (metodo === 8) datos = zlib.inflateRawSync(crudo, { maxOutputLength: tam + 1 });
    else throw new Error('El zip usa un método de compresión no admitido (' + metodo + ').');
    if (datos.length !== tam) throw new Error('El tamaño de ' + nombre + ' no coincide: el zip está dañado.');
    if (zlib.crc32(datos) !== crc) throw new Error('El contenido de ' + nombre + ' no coincide con su comprobación (CRC): el zip está dañado.');
    salida.push({ nombre: nombre, datos: datos });
  }
  return salida;
}

module.exports = { crearZip, leerZip, nombreSeguro };
