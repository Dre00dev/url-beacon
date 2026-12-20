/* Worker-only, fixed-source data downloads. No URL lookups or submissions. */
(() => {
  'use strict';
  const SOURCE='https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt';
  const INTERVAL=12*60*60*1000,MAX_AGE=7*24*60*60*1000,MAX_BYTES=25*1024*1024,MAX_HOSTS=1000000;
  let cache,loading,updating;
  function database(){return new Promise((resolve,reject)=>{
    const request=indexedDB.open('url-beacon-threat-feed',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('snapshots');
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });}
  async function read(){const db=await database();try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('snapshots','readonly'),r=tx.objectStore('snapshots').get('current');
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });}finally{db.close();}}
  async function write(value){const db=await database();try{await new Promise((resolve,reject)=>{
    const tx=db.transaction('snapshots','readwrite');tx.objectStore('snapshots').put(value,'current');
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error('Feed storage failed.'));tx.onerror=()=>{};
  });}finally{db.close();}}
  function parse(text){
    if(typeof text!=='string'||text.length>MAX_BYTES||/[<>\u0000]/.test(text))throw new Error('Invalid feed format.');
    const hosts=new Set();let invalid=0,total=0;
    for(const line of text.split(/\r?\n/)){
      const raw=line.trim();if(!raw||raw.startsWith('#'))continue;total++;
      if(total>MAX_HOSTS)throw new Error('Feed exceeds the entry limit.');
      try{
        const host=Sentinel.normalizeHost(raw);
        // Upstream's host file also contains public IPv4 addresses. Keep exact
        // public-IP reports; ignore loopback, private, link-local and multicast.
        if(/^\d+\.\d+\.\d+\.\d+$/.test(host)){
          const [a,b]=host.split('.').map(Number);
          if(a===0||a===10||a===127||a>=224||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127))continue;
        }else if(!BeaconIdentity.boundary(host).domain)throw new Error();
        hosts.add(host);
      }catch{invalid++;}
    }
    if(hosts.size<100||invalid>Math.max(10,total*0.01))throw new Error('Feed validation failed. Keeping the previous list.');
    return [...hosts].sort();
  }
  async function snapshot(){
    if(cache)return cache;
    if(!loading)loading=read().then(s=>{cache=s?{...s,hosts:new Set(s.hosts)}:{hosts:new Set(),checkedAt:0};return cache;}).finally(()=>{loading=null;});
    return loading;
  }
  function describe(s,enabled=true){
    return {source:'Phishing.Database',checkedAt:s.checkedAt||0,count:s.hosts.size,
      status:!enabled?'disabled':!s.checkedAt?'unavailable':Date.now()-s.checkedAt>MAX_AGE?'stale':'ready'};
  }
  async function inspect(host,enabled=true){
    if(!enabled)return {source:'Phishing.Database',status:'disabled',checkedAt:0,count:0,match:false};
    try{const s=await snapshot(),meta=describe(s);return {...meta,match:meta.status==='ready'&&s.hosts.has(host)};}
    catch{return {source:'Phishing.Database',status:'unavailable',checkedAt:0,count:0,match:false};}
  }
  async function boundedText(response){
    if(Number(response.headers.get('content-length')||0)>MAX_BYTES)throw new Error('Feed download is too large.');
    const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text='';
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)throw new Error('Feed download is too large.');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
    catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
    return text;
  }
  async function update(settings,api){
    if(!settings.enabled||settings.autoFeed===false)return;
    if(updating)return updating;
    updating=(async()=>{
      const s=await snapshot();if(s.checkedAt&&Date.now()-s.checkedAt<INTERVAL)return;
      const last=(await api.storage.local.get('feedAttempt')).feedAttempt||0;
      if(Date.now()-last<60*60*1000)return; // bound install/startup failures too
      await api.storage.local.set({feedAttempt:Date.now()});
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
      try{
        const response=await fetch(SOURCE,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-cache',signal:controller.signal});
        if(!response.ok)throw new Error('Feed download failed.');
        const hosts=parse(await boundedText(response));
        const next={hosts,checkedAt:Date.now(),source:SOURCE};
        await write(next);cache={...next,hosts:new Set(hosts)};
        await api.storage.local.set({feedSummary:describe(cache),feedLastError:false});
      }finally{clearTimeout(timer);}
    })().catch(async()=>{await api.storage.local.set({feedLastError:true}).catch(()=>{});}).finally(()=>{updating=null;});
    return updating;
  }
  globalThis.BeaconFeed=Object.freeze({SOURCE,INTERVAL,MAX_AGE,MAX_BYTES,parse,inspect,update,boundedText});
})();
