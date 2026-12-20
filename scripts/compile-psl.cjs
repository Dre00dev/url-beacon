// Compile the pinned PSL into packaged JS: no fetches at extension runtime.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'extension/data/public_suffix_list.dat'), 'utf8');
const rules = source.split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith('//')).map(rule => {
  const prefix = rule.startsWith('!') ? '!' : rule.startsWith('*.') ? '*.' : '';
  const domain = rule.slice(prefix.length);
  return prefix + new URL('https://' + domain).hostname;
});
const version = source.match(/VERSION: (.+)/)[1];
fs.writeFileSync(path.join(root, 'extension/psl-data.js'), '// Generated from the Mozilla Public Suffix List (MPL-2.0). See data/MPL-2.0.txt and data/public_suffix_list.dat.\n' +
  'globalThis.BeaconPSLData = ' + JSON.stringify({version, rules: rules.join('\n')}) + ';\n');
console.log('Compiled ' + rules.length + ' PSL rules, including private suffixes.');
