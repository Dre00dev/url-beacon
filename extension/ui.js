/* Shared extension-page helpers. All untrusted strings use textContent. */
globalThis.UI = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const $ = id => document.getElementById(id);
  async function send(message) {
    const r = await api.runtime.sendMessage(message);
    if (!r || r.error) throw new Error(r?.error || 'The extension did not respond. Try reloading it.');
    return r;
  }
  function message(text, error = false) {
    const el = $('message'); if (!el) return;
    el.textContent = text; el.className = 'message ' + (error ? 'error' : 'success');
  }
  const TITLES = {low: 'No strong signals', caution: 'Use caution', high: 'High suspicion', trusted: 'Trusted by you', unsupported: 'Not inspected'};
  function render(r) {
    const card = $('result'); if (card) card.dataset.level = r.level;
    if ($('verdict')) $('verdict').textContent = TITLES[r.level];
    if ($('hostname')) {
      const el=$('hostname'); el.replaceChildren();
      if (!r.hostname) el.textContent='Browser pages and non-web URLs are not inspected.';
      else {
        const domain=r.identity?.domain || r.hostname;
        const prefix=r.hostname.endsWith(domain)?r.hostname.slice(0,-domain.length):'';
        const strong=document.createElement('strong'); strong.textContent=domain;
        el.append(document.createTextNode(prefix),strong);
      }
    }
    if ($('identity-title')) {
      const id=r.identity;
      $('identity-title').textContent=!id?'Identity not inspected':id.status==='official'?'Known '+id.brand+' domain match':r.savedSite?'One of your saved sites':id.status==='unreviewed-host'?'Hostname not reviewed':r.trusted?'Trusted by you':'No directory match';
      $('identity-panel').dataset.identity=id?.status || 'unknown';
      $('identity-detail').textContent=!id?'Only HTTP and HTTPS addresses are inspected.':
        id.status==='official'?'Hostname matches the bundled directory. This does not verify page content or guarantee safety.':
        r.savedSite?'This matches an address you saved. Saving a site does not turn off warnings or verify its contents.':
        id.status==='unreviewed-host'?'Under '+id.brand+'’s known domain, but this hostname is not explicitly reviewed. It receives no official-host match.':
        r.trusted?'Your own trust rule is not independent identity verification.':
        'Not in the small bundled directory. An unknown site is not automatically suspicious.';
      $('domain-value').textContent=id?.domain || (r.hostname?'No registrable domain (IP address, local host, or suffix only).':'—');
      $('domain-note').textContent=id && !id.knownSuffix && id.domain?'Suffix is not listed in the bundled PSL; this boundary uses its default rule.':'';
      $('comparison').textContent=id?.lookalike?'Compare with '+id.lookalike.domain+' — '+id.lookalike.reason:r.personalLookalike?'Compare with your saved site: '+r.personalLookalike:'';
      const evidence=$('identity-evidence');
      evidence.textContent=id?.source?'Directory source: '+id.source+' · Checked '+id.checked+' · Exact hostname match':'Directory '+(id?.directoryVersion||'—')+' · Known matches cover selected hosts only';
    }
    if ($('score')) $('score').textContent = r.level === 'unsupported' || r.trusted ? '—' : r.score;
    if ($('meter')) $('meter').style.width = r.score + '%';
    if ($('summary')) $('summary').textContent = r.error || (r.trusted ? 'Your trust rule skips heuristics for this host and its subdomains.' : r.level === 'low' ? 'No strong URL signals found. This does not prove the site is safe.' : 'Local URL signals only. This is not a malware verdict.');
    if($('summary')&&r.feed?.match)$('summary').textContent='A community phishing report flags this address. Check it carefully before sharing personal information. Reports can be mistaken or outdated.';
    if($('summary')&&r.feed&&['unavailable','stale'].includes(r.feed.status))$('summary').textContent+=' The phishing list is currently unavailable or out of date.';
    if($('checks')){
      const el=$('checks');el.replaceChildren();
      const rows=[
        ['Address recognition',r.identity?.status==='official'?'Known '+r.identity.brand+' domain':r.savedSite?'Matches your saved address':'No official-host match'],
        ['Lookalike check',r.trusted?'Skipped by your trust rule':r.identity?.lookalike||r.personalLookalike?'Possible lookalike':'No close match found'],
        ['Displayed address',r.trusted?'Skipped by your trust rule':r.displayMismatch?'Different destination':r.labelProvided?'No mismatch found':'Not checked — no displayed address'],
        ['Phishing list',!r.feed?'Not checked':r.feed.status==='disabled'?'Off':r.feed.status!=='ready'?'Not checked — list unavailable or out of date':r.feed.match?'Reported phishing hostname':'No exact hostname match']
      ];
      if(!r.url)for(const row of rows)row[1]='Not checked';
      for(const [name,status] of rows){const row=document.createElement('div');row.className='check-row';const a=document.createElement('span'),b=document.createElement('span');a.textContent=name;b.textContent=status;row.append(a,b);el.append(row);}
      if(r.feed?.checkedAt){const p=document.createElement('p');p.className='notice';p.textContent='Phishing.Database list downloaded '+new Date(r.feed.checkedAt).toLocaleString()+'. This is the download time, not the age of each report.';el.append(p);}
    }
    if ($('signals')) {
      $('signals').replaceChildren();
      for (const reason of r.reasons) {
        const item = document.createElement('div'); item.className = 'signal';
        const weight = document.createElement('span'); weight.className = 'weight'; weight.textContent = reason.weight ? '+' + reason.weight : 'Review';
        const title = document.createElement('strong'); title.textContent = reason.title;
        const detail = document.createElement('p'); detail.textContent = reason.detail;
        item.append(weight, title, detail); $('signals').append(item);
      }
    }
  }
  return {api, $, send, message, render};
})();
