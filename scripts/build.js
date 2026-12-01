#!/usr/bin/env node
/* Prepara los archivos estáticos que la app sirve tal cual (sin bundler):
 *
 *  1. vendor/: copia Leaflet y las tipografías desde node_modules, para que
 *     el mapa y las fuentes funcionen offline y no dependan de CDNs.
 *  2. precache-manifest.js: lista de TODOS los archivos que el service
 *     worker guarda para modo offline, con un hash de su contenido como
 *     versión. Así cualquier cambio en un archivo genera una versión nueva
 *     del caché automáticamente (antes había que acordarse de subir
 *     CACHE_NAME a mano en service-worker.js).
 *
 * Uso: npm run build   (correrlo después de cambiar cualquier archivo de la app;
 * el test tests/precache.test.js falla si el manifiesto quedó desactualizado).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const nm = path.join(root, 'node_modules');

// Los archivos de texto se copian con finales de línea LF: algunos paquetes
// (leaflet.css) vienen con CRLF, y Git en Windows los convierte al subir.
// Sin normalizar, el archivo generado y la versión del caché offline
// cambiaban según el sistema operativo (y fallaba el chequeo del CI).
const TEXT_EXT = new Set(['.css', '.js', '.json', '.html', '.txt']);
function copy(from, to){
  const dest = path.join(root, to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (TEXT_EXT.has(path.extname(from))){
    fs.writeFileSync(dest, fs.readFileSync(path.join(nm, from), 'utf8').replace(/\r\n/g, '\n'));
  } else {
    fs.copyFileSync(path.join(nm, from), dest);
  }
}

function vendor(){
  copy('leaflet/dist/leaflet.js', 'vendor/leaflet/leaflet.js');
  copy('leaflet/dist/leaflet.css', 'vendor/leaflet/leaflet.css');
  ['layers.png', 'layers-2x.png', 'marker-icon.png', 'marker-icon-2x.png', 'marker-shadow.png']
    .forEach(f => copy(`leaflet/dist/images/${f}`, `vendor/leaflet/images/${f}`));
  const fonts = [
    ['@fontsource/nunito/files/nunito-latin-400-normal.woff2', 'Nunito', 400],
    ['@fontsource/nunito/files/nunito-latin-600-normal.woff2', 'Nunito', 600],
    ['@fontsource/nunito/files/nunito-latin-700-normal.woff2', 'Nunito', 700],
    ['@fontsource/nunito/files/nunito-latin-800-normal.woff2', 'Nunito', 800],
    ['@fontsource/baloo-2/files/baloo-2-latin-600-normal.woff2', 'Baloo 2', 600],
    ['@fontsource/baloo-2/files/baloo-2-latin-700-normal.woff2', 'Baloo 2', 700],
    ['@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff2', 'Baloo 2', 800],
  ];
  const css = ['/* Generado por scripts/build.js — no editar a mano. */'];
  fonts.forEach(([src, family, weight]) => {
    const file = path.basename(src);
    copy(src, `vendor/fonts/${file}`);
    css.push(`@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url('./${file}') format('woff2');}`);
  });
  fs.writeFileSync(path.join(root, 'vendor/fonts/fonts.css'), css.join('\n') + '\n');
}

// Archivos que forman la app (todo lo que el navegador pide de este sitio).
function appFiles(){
  const out = ['index.html', 'styles.css', 'logic.js', 'app.js', 'manifest.json'];
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).forEach(e => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(rel);
    else if (!e.name.endsWith('.map') && !e.name.startsWith('.')) out.push(rel);
  });
  ['js', 'icons', 'vendor'].forEach(walk);
  return out.sort();
}

function manifest(){
  const files = appFiles();
  const hash = crypto.createHash('sha256');
  files.forEach(f => { hash.update(f); hash.update(fs.readFileSync(path.join(root, f))); });
  const version = hash.digest('hex').slice(0, 12);
  const body = `// Generado por scripts/build.js — no editar a mano.\n` +
    `self.PRECACHE_VERSION = '${version}';\n` +
    `self.PRECACHE_FILES = ${JSON.stringify(['./', ...files.map(f => './' + f)], null, 2)};\n`;
  fs.writeFileSync(path.join(root, 'precache-manifest.js'), body);
  return { version, count: files.length };
}

module.exports = { appFiles, manifest };

if (require.main === module){
  if (!process.argv.includes('--manifest-only')) vendor();
  const { version, count } = manifest();
  console.log(`precache-manifest.js: ${count} archivos, versión ${version}`);
}
