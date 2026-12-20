/* Local heuristics, deliberately independent of browser APIs. No requests or telemetry. */
(() => {
  'use strict';
  if (typeof module !== 'undefined') {
    require('./psl-data.js'); require('./directory.js'); require('./identity.js');
  }
  const DEFAULTS = Object.freeze({enabled: true, warnHigh: true, inspectLinks: true, autoFeed: true, protected: [], trusted: [], blocked: []});
  const BRANDS = {
    paypal: ['paypal.com', 'paypal.me'], microsoft: ['microsoft.com', 'microsoftonline.com', 'live.com', 'office.com', 'office365.com'],
    google: ['google.com', 'google.co.uk', 'google.ca', 'google.com.co'], apple: ['apple.com', 'icloud.com'],
    amazon: ['amazon.com', 'amazon.co.uk', 'amazon.ca', 'amazon.de'], facebook: ['facebook.com', 'fb.com'],
    instagram: ['instagram.com'], netflix: ['netflix.com'], dropbox: ['dropbox.com'], coinbase: ['coinbase.com'],
    binance: ['binance.com'], chase: ['chase.com'], docusign: ['docusign.com', 'docusign.net']
  };
  const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'is.gd', 'buff.ly', 'ow.ly', 'rb.gy', 'cutt.ly'];
  const domainMatch = (host, domain) => host === domain || host.endsWith('.' + domain);
  const tidyHost = host => host.toLowerCase().replace(/\.$/, '');
  function normalizeHost(value) {
    if (typeof value !== 'string') throw new Error('Enter a hostname such as example.com.');
    const raw = value.trim();
    if (!raw || raw.length > 253 || /[\s/@?#:\\]/.test(raw)) throw new Error('Use a hostname only, without a scheme, path, wildcard, or port.');
    let host;
    try { host = tidyHost(new URL('https://' + raw).hostname); } catch { throw new Error('Invalid hostname.'); }
    if (!/^[a-z0-9.-]+$/.test(host) || host.split('.').some(l => !l || l.length > 63 || l.startsWith('-') || l.endsWith('-'))) throw new Error('Invalid hostname.');
    if (!host.includes('.') && host !== 'localhost') throw new Error('Use a complete hostname, such as example.com.');
    const boundary = BeaconIdentity.boundary(host);
    if (boundary.knownSuffix && !boundary.domain) throw new Error('A public or shared-hosting suffix cannot be trusted or blocked as a domain.');
    return host;
  }
  function parseList(text) {
    if (typeof text !== 'string' || text.length > 300000) throw new Error('List must be under 300 KB.');
    const lines = text.split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith('#'));
    if (lines.length > 2000) throw new Error('Each list supports up to 2,000 domains.');
    return [...new Set(lines.map((line, i) => {
      try { return normalizeHost(line); } catch (e) { throw new Error('Entry ' + (i + 1) + ': ' + e.message); }
    }))].sort();
  }
  function validateSettings(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid settings.');
    const out = {};
    for (const key of ['enabled', 'warnHigh', 'inspectLinks']) {
      if (typeof value[key] !== 'boolean') throw new Error('Invalid toggle: ' + key);
      out[key] = value[key];
    }
    if(value.autoFeed!==undefined&&typeof value.autoFeed!=='boolean')throw new Error('Invalid automatic updates setting.');
    out.autoFeed=value.autoFeed===undefined?true:value.autoFeed;
    for (const key of ['trusted', 'blocked', 'protected']) {
      const list=key==='protected'&&value[key]===undefined?[]:value[key];
      if (!Array.isArray(list) || list.some(x => typeof x !== 'string')) throw new Error('Invalid domain list: ' + key);
      out[key] = parseList(list.join('\n'));
    }
    return out;
  }
  function distance(a, b) {
    const row = Array.from({length: b.length + 1}, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0]; row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const old = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = old;
      }
    }
    return row[b.length];
  }
  function analyze(input, settings = DEFAULTS, context = {}) {
    const result = {url: '', hostname: '', score: 0, level: 'unsupported', reasons: [], trusted: false, blocked: false};
    if (typeof input !== 'string' || input.length > 32768) return {...result, error: 'Enter an HTTP or HTTPS URL under 32 KB.'};
    let url;
    try { url = new URL(input.trim()); } catch { return {...result, error: 'Enter a complete URL starting with https:// or http://.'}; }
    if (!['http:', 'https:'].includes(url.protocol)) return {...result, error: 'Only HTTP and HTTPS URLs are inspected.'};
    const host = tidyHost(url.hostname), labels = host.split('.');
    result.url = url.href; result.hostname = host;
    result.identity = BeaconIdentity.inspect(host);
    // Legacy official-domain exemptions never generate an identity badge.
    if (result.identity.lookalike) {
      const token = result.identity.lookalike.brand.toLowerCase();
      if ((BRANDS[token] || []).some(d => domainMatch(host, d))) result.identity.lookalike = null;
    }
    result.displayMismatch = BeaconIdentity.displayedMismatch(context.linkText, url.href);
    result.labelProvided = !!BeaconIdentity.displayedHost(context.linkText);
    result.savedSite = (settings.protected||[]).find(d=>host.replace(/^www\./,'')===d.replace(/^www\./,'')) || null;
    result.personalLookalike = null;
    if(!result.savedSite)for(const saved of settings.protected||[]){
      const target=BeaconIdentity.boundary(saved).domain||saved;
      if(result.identity.domain===target)continue;
      const token=target.split('.')[0];if(token.length<5)continue;
      const suffix=result.identity.suffix;
      const owned=suffix?host.slice(0,-suffix.length).replace(/\.$/,''):host;
      if(owned.split(/[.-]/).some(t=>{const sk=BeaconIdentity.skeleton(t);return sk===token||(Math.abs(sk.length-token.length)<=1&&distance(sk,token)===1);})){result.personalLookalike=saved;break;}
    }
    const add = (id, weight, title, detail) => { result.score += weight; result.reasons.push({id, weight, title, detail}); };
    if ((settings.blocked || []).some(d => domainMatch(host, d))) {
      add('blocklist', 100, 'On your blocked list', 'This hostname or a parent domain was added to your local blocklist.');
      result.blocked = true;
    } else if ((settings.trusted || []).some(d => domainMatch(host, d))) {
      result.trusted = true; result.level = 'trusted'; return result;
    }
    const local = host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host === '[::1]';
    if (url.username || url.password) add('userinfo', 35, 'Misleading address prefix', 'Text before @ is a username, not the destination. The destination is ' + host + '.');
    if (url.protocol === 'http:' && !local) add('http', 10, 'Unencrypted connection', 'HTTP does not encrypt traffic. This alone does not mean the site is malicious.');
    if ((/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith('[')) && !local) add('ip', 25, 'IP address instead of a domain', 'Raw addresses can hide site identity; legitimate servers also use them.');
    if (labels.some(x => x.startsWith('xn--'))) add('idn', 15, 'Internationalized domain', 'Punycode may represent a legitimate non-English name or a lookalike. Check the hostname carefully.');
    if (labels.length > 5 && !local) add('subdomains', 15, 'Many subdomains', 'A long chain of labels can disguise the actual domain owner.');
    if (host.length > 75) add('long-host', 10, 'Unusually long hostname', 'Long names can make misleading parts harder to notice.');
    if (host.split('-').length > 5) add('hyphens', 10, 'Many hyphens', 'Excessive separators are sometimes used in throwaway phishing domains.');
    if (SHORTENERS.some(d => domainMatch(host, d))) add('shortener', 15, 'Destination is hidden', 'This is a URL shortener. The final destination is not expanded or contacted.');
    const auth = /(?:login|log-in|signin|sign-in|verify|verification|secure|account|password|wallet|recovery|billing)/i;
    let impersonated = false;
    for (const [brand, official] of Object.entries(BRANDS)) {
      if (official.some(d => domainMatch(host, d))) continue;
      const tokens = labels.flatMap(l => l.split('-'));
      const match = tokens.some(t => t.includes(brand) || (t.length >= 5 && Math.abs(t.length - brand.length) <= 1 && distance(t, brand) === 1));
      if (match) {
        add('brand-' + brand, 35, 'Possible ' + brand + ' impersonation', 'The hostname resembles ' + brand + ' but is outside this extension’s small list of known official domains. Affiliates and regional domains may be legitimate.');
        impersonated = true; break;
      }
    }
    if (impersonated && auth.test(host + url.pathname)) add('brand-auth', 25, 'Brand name with account language', 'The address combines a brand-like hostname with a login, security, or account prompt.');
    if (/%(?:25){1,}(?:2e|2f|40|3a)/i.test(url.href)) add('encoding', 15, 'Nested URL encoding', 'Repeated encoding can obscure separators or a destination.');
    if (/\.(?:exe|scr|msi|bat|cmd|ps1|vbs|hta|apk)$/i.test(url.pathname)) add('download', 20, 'Executable download', 'Opening this link may download a program or script. Only run software from a source you trust.');
    const redirectKeys = ['url', 'redirect', 'redirect_uri', 'redirect_url', 'next', 'continue', 'target', 'dest'];
    for (const key of redirectKeys) {
      const val = url.searchParams.get(key);
      if (!val || val.length > 4096) continue;
      try {
        const dest = new URL(val);
        if (['http:', 'https:'].includes(dest.protocol) && tidyHost(dest.hostname) !== host) {
          add('redirect', 10, 'External redirect parameter', 'A URL parameter points to ' + tidyHost(dest.hostname) + '. This can be legitimate; the actual redirect is not followed.'); break;
        }
      } catch { /* not an absolute URL */ }
    }
    if (result.identity.lookalike) {
      const look = result.identity.lookalike;
      add('close-lookalike', Math.max(0, 60 - result.score), 'Possible ' + look.brand + ' lookalike',
        look.reason + ' Compare ' + host + ' with ' + look.domain + '. This is not proof of malicious ownership.');
    }
    if (result.displayMismatch) {
      const mismatch = result.displayMismatch;
      add('display-mismatch', Math.max(40, 60 - result.score), 'Displayed address differs from destination',
        'The label shows ' + mismatch.displayedHost + ', but this link points to ' + mismatch.actualHost + '. Redirect and tracking links can also cause this mismatch.');
    }
    if(result.personalLookalike)add('personal-lookalike',Math.max(0,60-result.score),'Resembles one of your saved sites',
      'This address resembles '+result.personalLookalike+', but its domain is different. Check the address before continuing.');
    result.score = Math.min(100, result.score);
    result.level = result.score >= 60 ? 'high' : result.score >= 25 ? 'caution' : 'low';
    return result;
  }
  function warningNeeded(result, settings) { return settings.enabled && (result.blocked || (settings.warnHigh && result.level === 'high')); }
  function withFeed(result,feed){
    result.feed=feed;
    if(result.url&&feed?.match&&!result.blocked){
      result.trusted=false;result.score=100;result.level='high';
      result.reasons.push({id:'threat-feed',weight:100,title:'Reported phishing address',detail:'This exact hostname is listed by Phishing.Database. The downloaded list is checked locally. Reports can be mistaken or outdated.'});
    }
    return result;
  }
  globalThis.Sentinel = Object.freeze({DEFAULTS, analyze, withFeed, normalizeHost, parseList, validateSettings, domainMatch, warningNeeded});
  if (typeof module !== 'undefined') module.exports = globalThis.Sentinel;
})();
