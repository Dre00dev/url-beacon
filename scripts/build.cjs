/* No bundler, dependencies, remote code, or install step needed. */
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
require('./compile-psl.cjs');
for (const browser of ['chromium', 'firefox']) {
  const dest = path.join(root, 'dist', browser);
  fs.rmSync(dest, {recursive: true, force: true});
  fs.mkdirSync(dest, {recursive: true});
  fs.cpSync(path.join(root, 'extension'), dest, {recursive: true});
  const file = path.join(dest, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (browser === 'firefox') {
    delete manifest.minimum_chrome_version;
    manifest.background = {scripts: ['psl-data.js', 'directory.js', 'identity.js', 'engine.js', 'feed.js', 'background.js']};
    manifest.browser_specific_settings = {gecko: {
      id: 'url-sentinel@local.example', strict_min_version: '140.0',
      data_collection_permissions: {required: ['none']}
    }};
  }
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
  console.log('Built dist/' + browser);
}
