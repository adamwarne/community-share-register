const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const pkg = require('../package.json');
const manifest = require('../manifest.json');
if (pkg.version !== manifest.version || require('../versions.json')[manifest.version] !== manifest.minAppVersion) {
  throw new Error('Release versions do not match');
}
execFileSync(process.execPath, ['--check', path.join(root, 'main.js')], {stdio:'inherit'});
const dest = path.join(root, 'dist');
fs.mkdirSync(dest, {recursive:true});
for (const name of ['main.js', 'manifest.json', 'styles.css']) fs.copyFileSync(path.join(root,name),path.join(dest,name));
