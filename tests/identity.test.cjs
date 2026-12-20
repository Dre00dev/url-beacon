const {test}=require('node:test');
const assert=require('node:assert/strict');
const {analyze,DEFAULTS,normalizeHost}=require('../extension/engine.js');
const {boundary,displayedMismatch}=global.BeaconIdentity;
test('Google identity is a case-insensitive exact reviewed-host match',()=>{
  const r=analyze('https://WWW.GOOGLE.COM./');
  assert.equal(r.identity.status,'official');assert.equal(r.identity.brand,'Google');assert.equal(r.score,0);
  assert.equal(r.identity.source,'https://www.google.com/');assert.ok(r.identity.checked);
});
test('go0Gle receives a lookalike review without account language',()=>{
  const r=analyze('https://www.go0Gle.com/');
  assert.equal(r.hostname,'www.go0gle.com');assert.equal(r.identity.status,'unknown');
  assert.equal(r.identity.lookalike.domain,'google.com');assert.equal(r.level,'high');
  assert.match(r.identity.lookalike.reason,/number/);
});
test('defensive-registration ownership is never asserted for lookalikes',()=>{
  const r=analyze('https://go0gle.com/');
  assert.ok(r.reasons.some(x=>x.detail.includes('not proof of malicious ownership')));
});
test('near spelling and transposition-like two-edit patterns have bounded coverage',()=>{
  assert.equal(analyze('https://gogle.example/').level,'high');
  assert.equal(analyze('https://micros0ft.example/').level,'high');
  assert.equal(analyze('https://google.com.evil.example/').level,'high');
});
test('non-reviewed subdomains do not inherit a positive badge',()=>{
  for(const host of ['sites.google.com','evil.sites.google.com','docs.google.com','random.google.com']) {
    const r=analyze('https://'+host);assert.equal(r.identity.status,'unreviewed-host',host);assert.equal(r.identity.lookalike,null);
  }
});
test('brand tokens in path, query, and fragment do not create identity or impersonation',()=>{
  const r=analyze('https://example.com/google?brand=paypal#apple');
  assert.equal(r.identity.status,'unknown');assert.equal(r.score,0);
});
test('directory absence and user trust do not create official identity',()=>{
  const r=analyze('https://myportal.example/',{...DEFAULTS,trusted:['myportal.example']});
  assert.equal(r.level,'trusted');assert.equal(r.identity.status,'unknown');assert.equal(r.identity.source,null);
});
test('legacy alternate official domain is exempt, without new positive identity claim',()=>{
  assert.equal(analyze('https://google.co.uk/').score,0);
  assert.equal(analyze('https://google.co.uk/').identity.status,'unknown');
});
test('official identity never suppresses HTTP, credentials, downloads, or block rules',()=>{
  assert.ok(analyze('http://www.google.com/').score>0);
  assert.ok(analyze('https://user@www.google.com/').score>0);
  assert.ok(analyze('https://www.google.com/file.exe').score>0);
  const r=analyze('https://www.google.com/',{...DEFAULTS,blocked:['google.com']});
  assert.equal(r.identity.status,'official');assert.equal(r.blocked,true);assert.equal(r.level,'high');
});
test('PSL handles multi-label suffixes, private suffixes and unknown suffixes',()=>{
  assert.equal(boundary('shop.example.co.uk').domain,'example.co.uk');
  assert.equal(boundary('google.github.io').domain,'google.github.io');
  assert.equal(boundary('x.google.github.io').domain,'google.github.io');
  assert.equal(boundary('co.uk').domain,null);assert.equal(boundary('github.io').domain,null);
  assert.equal(boundary('a.evil.example').domain,'evil.example');assert.equal(boundary('a.evil.example').knownSuffix,false);
});
test('PSL wildcard and exception rules apply correctly',()=>{
  assert.equal(boundary('a.b.ck').domain,'a.b.ck');
  assert.equal(boundary('b.ck').domain,null);
  assert.equal(boundary('www.ck').domain,'www.ck');
  assert.equal(boundary('x.www.ck').domain,'www.ck');
  assert.equal(boundary('a.city.kawasaki.jp').domain,'city.kawasaki.jp');
});
test('a shared platform suffix is not evidence that its tenant impersonates the platform',()=>{
  const normal=analyze('https://myproject.github.io/');
  assert.equal(normal.identity.lookalike,null);assert.equal(normal.score,0);
  const deceptive=analyze('https://google.github.io/');
  assert.equal(deceptive.identity.lookalike.brand,'Google');assert.equal(deceptive.level,'high');
});
test('IP and local-only hostnames do not pretend to be registered domains',()=>{
  for(const h of ['127.0.0.1','8.8.8.8','[::1]','localhost'])assert.equal(boundary(h).domain,null);
});
test('public and private hosting suffixes cannot become sweeping trust rules',()=>{
  for(const h of ['co.uk','github.io','com'])assert.throws(()=>normalizeHost(h));
});
test('selected Cyrillic and Greek IDN lookalikes are checked locally',()=>{
  assert.equal(analyze('https://аррӏе.example/').identity.lookalike.domain,'apple.com');
  assert.equal(analyze('https://gοοgle.example/').identity.lookalike.domain,'google.com');
  assert.equal(analyze('https://例子.测试/').identity.lookalike,null);
});
test('displayed-domain mismatch promotes a review even when destination is ordinary',()=>{
  const r=analyze('https://elsewhere.example/',DEFAULTS,{linkText:'www.google.com'});
  assert.equal(r.level,'high');assert.equal(r.displayMismatch.displayedHost,'www.google.com');
  assert.ok(r.reasons.some(x=>x.id==='display-mismatch'));
});
test('a known official destination can still have a misleading displayed label',()=>{
  const r=analyze('https://www.google.com/',DEFAULTS,{linkText:'www.paypal.com'});
  assert.equal(r.identity.status,'official');assert.equal(r.level,'high');
});
test('generic, hidden-style, truncated or email text is not parsed as a displayed domain',()=>{
  for(const label of ['Click here','View Google account','google.com…','goo...gle.com','hello@google.com','/google.com','javascript:google.com'])assert.equal(displayedMismatch(label,'https://example.com'),null,label);
});
test('same host, case, trailing dot, protocol change and www-only differences do not warn',()=>{
  for(const label of ['google.com','WWW.GOOGLE.COM.','http://google.com/a','https://www.google.com/'])assert.equal(displayedMismatch(label,'https://www.google.com/'),null,label);
});
test('distinct hostnames within the same domain are still disclosed as mismatches',()=>{
  assert.ok(displayedMismatch('accounts.google.com','https://mail.google.com'));
});
test('HTML-like labels and javascript destinations cannot execute during analysis',()=>{
  assert.equal(displayedMismatch('<img/src=x>','https://example.com'),null);
  assert.equal(analyze('javascript:alert(1)',DEFAULTS,{linkText:'google.com'}).level,'unsupported');
});
test('bundled PSL parser passes the upstream public-suffix domain test vectors',()=>{
  const fs=require('node:fs'),path=require('node:path');
  const source=fs.readFileSync(path.join(__dirname,'psl-upstream.txt'),'utf8');
  let count=0;
  for(const line of source.split('\n')) {
    const m=line.match(/^checkPublicSuffix\((null|'[^']*'), (null|'[^']*')\);/);if(!m)continue;
    const input=m[1]==='null'?null:m[1].slice(1,-1);
    const expected=m[2]==='null'?null:new URL('https://'+m[2].slice(1,-1)).hostname;
    assert.equal(boundary(input).domain,expected,String(input));count++;
  }
  assert.ok(count>=75,'must run the complete upstream fixture');
});
