(() => {
  'use strict';
  const exact = new Set(), wildcard = new Set(), exceptions = new Set();
  for (const rule of BeaconPSLData.rules.split('\n')) {
    if (rule.startsWith('!')) exceptions.add(rule.slice(1));
    else if (rule.startsWith('*.')) wildcard.add(rule.slice(2));
    else exact.add(rule);
  }
  const clean = h => h.toLowerCase().replace(/\.$/, '');
  const within = (h, d) => h === d || h.endsWith('.' + d);
  function boundary(host) {
    if (typeof host !== 'string' || !host || host.startsWith('.') || host.includes('..')) return {domain:null,suffix:null,knownSuffix:false};
    host = clean(host);
    try { if (/[^\x00-\x7f]/.test(host)) host=new URL('https://'+host).hostname; } catch { return {domain:null,suffix:null,knownSuffix:false}; }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith('[') || !host.includes('.')) return {domain: null, suffix: null, knownSuffix: false};
    const labels = host.split('.'); let count = 1, knownSuffix = false;
    for (let i=0;i<labels.length;i++) {
      const part = labels.slice(i).join('.');
      if (exceptions.has(part)) { count = labels.length-i-1; knownSuffix = true; break; }
      if (exact.has(part)) { count = Math.max(count, labels.length-i); knownSuffix = true; }
      if (i>0 && wildcard.has(part)) { count = Math.max(count, labels.length-i+1); knownSuffix = true; }
    }
    return {domain: labels.length>count ? labels.slice(-count-1).join('.') : null, suffix: labels.slice(-count).join('.'), knownSuffix};
  }
  function distance(a,b) {
    const row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){let prev=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=old;}}
    return row[b.length];
  }
  // Bounded RFC 3492 decoder: used only for lookalike comparison, never display.
  function decodeLabel(label) {
    if(!label.startsWith('xn--')) return label;
    try {
      const s=label.slice(4),out=[];let n=128,i=0,bias=72,pos=0;
      const dash=s.lastIndexOf('-');if(dash>=0){for(const c of s.slice(0,dash))out.push(c.charCodeAt(0));pos=dash+1;}
      const adapt=(delta,points,first)=>{delta=first?Math.floor(delta/700):delta>>1;delta+=Math.floor(delta/points);let k=0;while(delta>455){delta=Math.floor(delta/35);k+=36;}return k+Math.floor(36*delta/(delta+38));};
      while(pos<s.length){const old=i;let w=1;for(let k=36;;k+=36){if(pos>=s.length)throw Error();const c=s.charCodeAt(pos++);const digit=c>=48&&c<=57?c-22:c>=65&&c<=90?c-65:c>=97&&c<=122?c-97:99;if(digit>=36)throw Error();i+=digit*w;if(!Number.isSafeInteger(i))throw Error();const t=k<=bias?1:k>=bias+26?26:k-bias;if(digit<t)break;w*=36-t;if(!Number.isSafeInteger(w))throw Error();}const len=out.length+1;bias=adapt(i-old,len,old===0);n+=Math.floor(i/len);i%=len;if(n>0x10ffff)throw Error();out.splice(i++,0,n);}
      return String.fromCodePoint(...out);
    } catch { return label; }
  }
  const CONFUSABLES = {'0':'o','1':'l','3':'e','5':'s','7':'t','а':'a','е':'e','о':'o','р':'p','с':'c','х':'x','у':'y','і':'i','ј':'j','ӏ':'l','ԁ':'d','α':'a','ο':'o','ρ':'p','ν':'v'};
  const skeleton = text => [...decodeLabel(text).normalize('NFKC').toLowerCase()].map(c=>CONFUSABLES[c]||c).join('');
  function inspect(host) {
    host=clean(host); const parts=boundary(host);
    const match=BeaconDirectory.entries.find(e=>e.hosts.includes(host));
    const result={...parts, hostname:host, status:match?'official':'unknown', brand:match?.brand||null, source:match?.source||null, checked:match?.checked||null, directoryVersion:BeaconDirectory.version, pslVersion:BeaconPSLData.version, lookalike:null};
    if(match) return result;
    const parent=BeaconDirectory.entries.find(e=>parts.domain===e.domain);
    if(parent) {result.status='unreviewed-host';result.brand=parent.brand;return result;}
    // Compare hostname labels only: never paths, query strings or visible prose.
    // Public/private suffix labels identify the platform, not the tenant.
    // E.g. project.github.io must not impersonate GitHub merely for its suffix.
    const hostLabels=host.split('.');
    const ownedLabels=parts.suffix?hostLabels.slice(0,-parts.suffix.split('.').length):hostLabels;
    const tokens=ownedLabels.flatMap(l=>[l,...l.split('-')]).filter(t=>t.length>=4&&t.length<=64);
    for(const e of BeaconDirectory.entries) {
      // A known alternative official domain from legacy heuristics is exempted
      // by engine.js; that exemption never creates a positive identity badge.
      const candidate=tokens.find(t=>{const s=skeleton(t);return s===e.token || (s.length>=5&&Math.abs(s.length-e.token.length)<=1&&distance(s,e.token)===1);});
      if(candidate){result.lookalike={brand:e.brand,domain:e.domain,label:candidate,reason: /0/.test(candidate)&&e.token.includes('o') ? 'The number “0” resembles the letter “o”.' : 'The hostname resembles a known brand but is outside its checked domain.'};break;}
    }
    return result;
  }
  function displayedHost(text) {
    if(typeof text!=='string'||text.length>2048) return null;
    const t=text.trim();
    // Require the entire visible label to be a bare domain or absolute web URL.
    // Generic prose, elided addresses, emails and relative paths are not evidence.
    if(!t||/[\s…]/.test(t)||t.includes('...'))return null;
    if(!/^https?:\/\//i.test(t)&&!/^([\p{L}\p{N}-]+\.)+[\p{L}\p{N}-]+\.?\/?$/u.test(t))return null;
    try {
      const shown=new URL(/^https?:\/\//i.test(t)?t:'https://'+t);
      if(!['http:','https:'].includes(shown.protocol)||shown.username||shown.password)return null;
      return clean(shown.hostname);
    } catch{return null;}
  }
  function displayedMismatch(text,actualUrl){
    const b=displayedHost(text);if(!b)return null;
    try{
      const a=clean(new URL(actualUrl).hostname);
      if(a===b||a.replace(/^www\./,'')===b.replace(/^www\./,''))return null;
      return {displayedHost:b,actualHost:a};
    } catch{return null;}
  }
  globalThis.BeaconIdentity=Object.freeze({boundary,inspect,displayedHost,displayedMismatch,skeleton});
})();
