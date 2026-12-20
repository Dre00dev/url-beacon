// Optional: npm install --no-save fake-indexeddb; npm run test:feed
const {IDBFactory}=require('fake-indexeddb');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const extension=path.resolve(__dirname,'../extension');
const fixture=Array.from({length:100},(_,i)=>'reported-'+i+'.example').join('\n');
function worker(database=new IDBFactory(),data={}){
  let clock=Date.now(),failure=false;
  const calls=[];
  const api={storage:{local:{async get(key){return {[key]:data[key]};},async set(obj){Object.assign(data,obj);}}}};
  const context=vm.createContext({console,URL,Set,TextDecoder,AbortController,setTimeout,clearTimeout,indexedDB:database,
    Date:class extends Date{static now(){return clock;}},
    fetch:async(url,options)=>{calls.push({url,options});if(failure)throw new Error('offline');return new Response(fixture,{headers:{'content-type':'text/plain'}});}
  });
  for(const file of ['psl-data.js','directory.js','identity.js','engine.js','feed.js'])vm.runInContext(fs.readFileSync(path.join(extension,file),'utf8'),context);
  return {feed:context.BeaconFeed,settings:context.Sentinel.DEFAULTS,api,calls,database,data,advance(ms){clock+=ms;},fail(){failure=true;}};
}
(async()=>{
  const t=worker();
  assert.equal((await t.feed.inspect('reported-1.example')).status,'unavailable');
  await t.feed.update(t.settings,t.api);
  assert.equal(t.calls.length,1);assert.equal(t.calls[0].url,t.feed.SOURCE);
  for(const key of ['credentials','referrerPolicy','redirect'])assert.equal(t.calls[0].options[key],{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'}[key]);
  assert.equal((await t.feed.inspect('reported-1.example')).match,true);
  assert.equal((await t.feed.inspect('sub.reported-1.example')).match,false);
  assert.equal((await t.feed.inspect('unreported.example')).match,false);
  console.log('PASS automatic fixed-source download and exact-host lookup');
  await t.feed.update(t.settings,t.api);assert.equal(t.calls.length,1);
  t.advance(t.feed.INTERVAL+1);t.fail();await t.feed.update(t.settings,t.api);
  assert.equal(t.calls.length,2);assert.equal(t.data.feedLastError,true);
  assert.equal((await t.feed.inspect('reported-1.example')).match,true);
  await t.feed.update(t.settings,t.api);assert.equal(t.calls.length,2);
  console.log('PASS freshness interval, offline fallback, failure backoff');
  const restarted=worker(t.database,t.data);
  assert.equal((await restarted.feed.inspect('reported-1.example')).match,true);
  assert.equal(restarted.calls.length,0);
  console.log('PASS IndexedDB cache survives service-worker replacement');
  t.advance(t.feed.MAX_AGE+1);
  const expired=await t.feed.inspect('reported-1.example');assert.equal(expired.status,'stale');assert.equal(expired.match,false);
  assert.equal((await t.feed.inspect('reported-1.example',false)).status,'disabled');
  console.log('PASS seven-day expiry and disabled-feed result');
  const off=worker();await off.feed.update({...off.settings,autoFeed:false},off.api);await off.feed.update({...off.settings,enabled:false},off.api);assert.equal(off.calls.length,0);
  console.log('PASS paused or disabled protection makes no update requests');
  console.log('All 5 feed integration scenarios passed (mock network, IndexedDB implementation).');
})().catch(e=>{console.error(e);process.exitCode=1;});
