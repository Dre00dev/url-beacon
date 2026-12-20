const {test}=require('node:test'),assert=require('node:assert/strict');
const S=require('../extension/engine.js');require('../extension/feed.js');
const F=global.BeaconFeed;
const fixture=()=>Array.from({length:100},(_,i)=>'reported-'+i+'.example').join('\n');
test('feed parser validates and deduplicates domains without visiting them',()=>{
  const list=F.parse(fixture()+'\nreported-1.example\n# comment\n');assert.equal(list.length,100);
  assert.ok(list.includes('reported-1.example'));
});
test('feed parser rejects HTML, oversized bodies and suspicious format changes',()=>{
  assert.throws(()=>F.parse('<html>'+fixture()));assert.throws(()=>F.parse('a'.repeat(F.MAX_BYTES+1)));
  assert.throws(()=>F.parse(fixture()+'\n'+Array(20).fill('https://bad.example').join('\n')));
  assert.throws(()=>F.parse('single.example'));
});
test('upstream public IPv4 reports are accepted while private addresses are ignored',()=>{
  const hosts=F.parse(fixture()+'\n8.8.4.4\n127.0.0.1\n192.168.1.1\n10.0.0.1\n');
  assert.ok(hosts.includes('8.8.4.4'));assert.equal(hosts.includes('127.0.0.1'),false);assert.equal(hosts.includes('192.168.1.1'),false);
});
test('a reported host promotes a warning without asserting certainty or disabling continue',()=>{
  const r=S.withFeed(S.analyze('https://example.com/'),{status:'ready',source:'Phishing.Database',match:true});
  assert.equal(r.level,'high');assert.equal(r.blocked,false);assert.equal(r.score,100);assert.ok(r.reasons.some(x=>x.detail.includes('mistaken')));
});
test('saved important sites do not turn off existing risk checks',()=>{
  const settings={...S.DEFAULTS,protected:['example.com']};
  const r=S.analyze('http://www.example.com/file.exe',settings);assert.equal(r.savedSite,'example.com');assert.ok(r.score>0);
});
test('saved-site lookalikes warn while the actual site remains unverified by the directory',()=>{
  const settings={...S.DEFAULTS,protected:['mybank.com']};
  assert.equal(S.analyze('https://myb4nk.com/',settings).level,'high');
  const genuine=S.analyze('https://www.mybank.com/',settings);assert.equal(genuine.level,'low');assert.equal(genuine.identity.status,'unknown');assert.equal(genuine.savedSite,'mybank.com');
});
test('protected domains do not misidentify another hostname under the same registered domain',()=>{
  const settings={...S.DEFAULTS,protected:['online.mybank.com']};
  assert.equal(S.analyze('https://support.mybank.com/',settings).personalLookalike,null);
});
test('old settings migrate automatic updates and saved sites without erasing existing lists',()=>{
  const s=S.validateSettings({enabled:true,warnHigh:true,inspectLinks:true,trusted:['example.com'],blocked:[]});
  assert.equal(s.autoFeed,true);assert.deepEqual(s.protected,[]);assert.deepEqual(s.trusted,['example.com']);
  assert.throws(()=>S.validateSettings({...S.DEFAULTS,autoFeed:'yes'}));
});
test('generic link labels are reported as not checked, rather than passing address comparison',()=>{
  assert.equal(S.analyze('https://example.com/',S.DEFAULTS,{linkText:'Click here'}).labelProvided,false);
  assert.equal(S.analyze('https://example.com/',S.DEFAULTS,{linkText:'www.example.com'}).labelProvided,true);
});
