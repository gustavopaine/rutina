// El service worker precachea la lista de precache-manifest.js. Si se agrega
// o cambia un archivo de la app sin correr `npm run build`, la app instalada
// no lo tendría offline (o seguiría con la versión vieja): este test lo frena.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { appFiles } = require('../scripts/build.js');

const root = path.join(__dirname, '..');

function loadManifest(){
  const sandbox = { self: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'precache-manifest.js'), 'utf8'), sandbox);
  return sandbox.self;
}

test('precache-manifest.js lista exactamente los archivos de la app', () => {
  const { PRECACHE_FILES } = loadManifest();
  const expected = ['./', ...appFiles().map(f => './' + f)];
  assert.deepEqual([...PRECACHE_FILES].sort(), expected.sort(),
    'Manifiesto desactualizado: corré `npm run build`.');
});

test('precache-manifest.js está al día con el contenido (versión)', () => {
  const before = fs.readFileSync(path.join(root, 'precache-manifest.js'), 'utf8');
  const { manifest } = require('../scripts/build.js');
  manifest();
  const after = fs.readFileSync(path.join(root, 'precache-manifest.js'), 'utf8');
  fs.writeFileSync(path.join(root, 'precache-manifest.js'), before);
  assert.equal(before, after, 'Hay archivos modificados después del último build: corré `npm run build`.');
});

test('cada módulo importado por la app existe y está en el precache', () => {
  const files = new Set(appFiles());
  const re = /from '(\.{1,2}\/[^']+)'/g;
  files.forEach(f => {
    if (!f.endsWith('.js') || !(f === 'app.js' || f.startsWith('js/'))) return;
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of src.matchAll(re)){
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]));
      assert.ok(files.has(target), `${f} importa ${m[1]}, que no está en la app`);
    }
  });
});
