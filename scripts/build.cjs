const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const pkg = require('../package.json');
const manifest = require('../manifest.json');
if (pkg.version !== manifest.version || require('../versions.json')[manifest.version] !== manifest.minAppVersion) {
  throw new Error('Release versions do not match');
}
// The readable source is already valid CommonJS. Generate the exact root
// artifact required by Obsidian, even if the scanner removed main.js first.
fs.copyFileSync(path.join(root, 'src', 'main.js'), path.join(root, 'main.js'));
const dest = path.join(root, 'dist');
fs.mkdirSync(dest, {recursive:true});
for (const name of ['main.js', 'manifest.json', 'styles.css']) {
  fs.copyFileSync(path.join(root, name), path.join(dest, name));
}
