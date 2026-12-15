const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const manifest = require('../manifest.json');
const { version } = manifest;

if (!/^\d+\.\d+\.\d+$/.test(version) || version !== require('../package.json').version) {
  throw Error('Use the same x.y.z version in manifest.json and package.json.');
}
const dir = path.join(root, 'dist', version);
fs.mkdirSync(dir, { recursive: true });
for (const name of ['main.js', 'manifest.json', 'styles.css']) {
  fs.copyFileSync(path.join(root, name), path.join(dir, name));
}
console.log('Release assets ready in ' + dir);
