const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { version } = require('../package.json');
const manifest = require('../manifest.json');

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw Error('Obsidian requires a stable x.y.z version.');
}

manifest.version = version;
fs.writeFileSync('manifest.json', JSON.stringify(manifest, null, 2) + '\n');
execFileSync('git', ['add', '--', 'manifest.json']);
