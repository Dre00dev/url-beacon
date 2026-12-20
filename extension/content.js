(() => {
  'use strict';
  const api=globalThis.browser||globalThis.chrome;
  let settings={...Sentinel.DEFAULTS},ready=false,bubble,sequence=0;
  const cache=new Map();
  api.runtime.sendMessage({type:'settings'}).then(r=>{if(r.settings){settings=r.settings;ready=true;}}).catch(()=>{});
  api.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(changes.settings){settings={...Sentinel.DEFAULTS,...changes.settings.newValue};ready=true;}
    if(changes.settings||changes.feedSummary){cache.clear();hide();}
  });
  function hide(){sequence++;if(bubble){bubble.remove();bubble=null;}}
  function link(event){return event.composedPath().find(node=>node?.tagName==='A'&&node.href);}
  const label=a=>String(a.innerText||a.textContent||'').slice(0,2048);
  const key=a=>a.href+'\n'+label(a);
  function show(r){
    if(!r.identity||(!['high','caution'].includes(r.level)&&r.identity.status!=='official'&&!r.savedSite))return;
    bubble=document.createElement('div');const shadow=bubble.attachShadow({mode:'closed'}),box=document.createElement('div');
    const id=r.identity;
    const verdict=r.blocked?'Blocked domain':r.level==='high'?'Check this link carefully':id.status==='official'?'Known '+id.brand+' domain match':r.savedSite?'One of your saved sites':'Use caution';
    const lead=document.createElement('strong');lead.textContent='URL Beacon · '+verdict;
    const address=document.createElement('div'),domain=id.domain||r.hostname;
    const strong=document.createElement('strong');strong.textContent=domain;
    address.append(document.createTextNode(r.hostname.endsWith(domain)?r.hostname.slice(0,-domain.length):''),strong);
    const info=document.createElement('div');info.textContent=r.reasons.length?r.reasons.map(x=>x.title).join(' · '):'Address recognized. Page contents are not verified.';
    if(id.lookalike)info.textContent+='\nCompare with '+id.lookalike.domain+'. '+id.lookalike.reason;
    if(r.personalLookalike)info.textContent+='\nCompare with your saved site: '+r.personalLookalike;
    box.append(lead,address,info);
    box.style.cssText='background:#101d2d;color:#f0f7fa;border:1px solid #72d7bb;border-radius:10px;padding:12px 16px;font:13px/1.5 system-ui;box-shadow:0 8px 28px #0005;white-space:pre-line;overflow-wrap:anywhere;max-width:400px;';
    shadow.append(box);bubble.style.cssText='all:initial;position:fixed;bottom:18px;left:18px;z-index:2147483647;pointer-events:none;';
    (document.body||document.documentElement).append(bubble);
  }
  document.addEventListener('pointerover',async event=>{
    hide();if(!ready||!settings.enabled||!settings.inspectLinks)return;
    const a=link(event);if(!a)return;const ticket=sequence,k=key(a);
    let r=Sentinel.analyze(a.href,settings,{linkText:label(a)});
    try{const reply=await api.runtime.sendMessage({type:'analyze',url:a.href,linkText:label(a)});if(reply?.result)r=reply.result;}catch{}
    if(ticket!==sequence)return;
    cache.set(k,{result:r,at:Date.now()});if(cache.size>64)cache.delete(cache.keys().next().value);
    show(r);
  },true);
  document.addEventListener('pointerout',hide,true);document.addEventListener('scroll',hide,true);
  for(const name of ['click','auxclick'])document.addEventListener(name,event=>{
    if(!ready||!settings.enabled||!settings.inspectLinks||(name==='auxclick'&&event.button!==1))return;
    const a=link(event);if(!a)return;
    const cached=cache.get(key(a));
    const r=cached&&Date.now()-cached.at<15000?cached.result:Sentinel.analyze(a.href,settings,{linkText:label(a)});
    if(!Sentinel.warningNeeded(r,settings))return;
    event.preventDefault();event.stopImmediatePropagation();hide();
    api.runtime.sendMessage({type:'warn-link',url:r.url,linkText:label(a)}).catch(()=>{});
  },true);
})();
