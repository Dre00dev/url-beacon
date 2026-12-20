const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const extension=path.join(root,'extension');
test('extension JavaScript parses; only the fixed-source feed module can fetch',()=>{
  for(const name of fs.readdirSync(extension).filter(n=>n.endsWith('.js'))) {
    const source=fs.readFileSync(path.join(extension,name),'utf8');
    assert.doesNotThrow(()=>new vm.Script(source),name);
    assert.equal(/\b(?:XMLHttpRequest|WebSocket|EventSource|eval)\s*\(/.test(source),false,name);
    if(name!=='feed.js')assert.equal(/\bfetch\s*\(/.test(source),false,name);
    assert.equal(/\bnew\s+Function\s*\(/.test(source),false,name);
  }
});
test('manifest assets exist and CSP limits connections to self and one feed path',()=>{
  const m=JSON.parse(fs.readFileSync(path.join(extension,'manifest.json'),'utf8'));
  assert.equal(m.manifest_version,3);
  assert.equal(m.name,'URL Beacon — Local URL Detector');
  assert.equal(m.action.default_title,'URL Beacon');
  assert.equal(m.version,'1.2.0');
  assert.ok(m.content_security_policy.extension_pages.includes("connect-src 'self' https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt;"));
  assert.ok(m.permissions.includes('contextMenus'));assert.ok(m.permissions.includes('alarms'));
  const files=[m.background.service_worker,m.action.default_popup,m.options_ui.page,...Object.values(m.icons),...m.content_scripts.flatMap(x=>x.js),...m.web_accessible_resources.flatMap(x=>x.resources)];
  for(const f of files) assert.ok(fs.existsSync(path.join(extension,f)),f);
});
test('extension HTML uses local assets and no inline handlers',()=>{
  for(const file of fs.readdirSync(extension).filter(n=>n.endsWith('.html'))) {
    const source=fs.readFileSync(path.join(extension,file),'utf8');
    assert.equal(/\son\w+\s*=/i.test(source),false,file);
    for(const m of source.matchAll(/(?:src|href)="([^"]+)"/g)) {
      assert.equal(/^(?:https?:)?\/\//.test(m[1]),false,file);
      assert.ok(fs.existsSync(path.join(extension,m[1])),file+': '+m[1]);
    }
  }
});
