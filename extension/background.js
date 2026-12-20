/* MV3 service worker on Chromium; event background scripts on Firefox. */
if (typeof importScripts === 'function') importScripts('psl-data.js', 'directory.js', 'identity.js', 'engine.js', 'feed.js');
const api = globalThis.browser || globalThis.chrome;
let settingsCache;
let writeQueue = Promise.resolve();
const navigationEpochs = new Map();
async function settings() {
  if (!settingsCache) settingsCache = {...Sentinel.DEFAULTS, ...(await api.storage.local.get('settings')).settings};
  return settingsCache;
}
async function analyzeURL(url,s,context={}){
  const r=Sentinel.analyze(url,s,context);
  if(r.url)return Sentinel.withFeed(r,await BeaconFeed.inspect(r.hostname,s.autoFeed!==false));
  return r;
}
function warningUrl(url, label = '') { return api.runtime.getURL('warning.html') + (label ? '?label=' + encodeURIComponent(label.slice(0,2048)) : '') + '#' + url; }
async function syncRules(s) {
  const addRules = s.enabled && s.blocked.length ? [{id: 1, priority: 1,
    action: {type: 'redirect', redirect: {regexSubstitution: api.runtime.getURL('warning.html') + '#\\0'}},
    condition: {regexFilter: '^https?://.*', requestDomains: s.blocked, resourceTypes: ['main_frame']}
  }] : [];
  await api.declarativeNetRequest.updateDynamicRules({removeRuleIds: [1], addRules});
}
function saveSettings(value) {
  const operation = writeQueue.catch(() => {}).then(async () => {
    const next = Sentinel.validateSettings(value);
    const previous = await settings();
    await syncRules(next);
    try { await api.storage.local.set({settings: next}); settingsCache = next; }
    catch (error) { await syncRules(previous); throw error; }
    const tabs = await api.tabs.query({});
    await Promise.allSettled(tabs.map(tab => updateBadge(tab.id, tab.url || '', next)));
    BeaconFeed.update(next,api).catch(console.error);
    return next;
  });
  writeQueue = operation; return operation;
}
async function updateBadge(tabId, url, s) {
  const r = await analyzeURL(url, s);
  const text = !s.enabled ? 'OFF' : r.level === 'unsupported' ? '' : r.level === 'trusted' ? 'OK' : r.level === 'high' ? '!' : r.level === 'caution' ? '?' : '·';
  const color = !s.enabled ? '#64748b' : r.level === 'high' ? '#e75c68' : r.level === 'caution' ? '#e4b35e' : '#2a877b';
  await api.action.setBadgeText({tabId, text});
  await api.action.setBadgeBackgroundColor({tabId, color});
  await api.action.setTitle({tabId, title: 'URL Beacon: ' + (!s.enabled ? 'paused' : r.level === 'low' ? 'no strong signals — not a safety guarantee' : r.level)});
}
async function navigate(details, epoch) {
  if (details.frameId !== 0 || details.tabId < 0) return;
  const s = await settings();
  if (navigationEpochs.get(details.tabId) !== epoch) return;
  await updateBadge(details.tabId, details.url, s);
  const r = await analyzeURL(details.url, s);
  if (!Sentinel.warningNeeded(r, s)) return;
  const key = 'bypass:' + details.tabId;
  const token = (await api.storage.session.get(key))[key];
  if (!r.blocked && token && token.url === r.url && token.expires > Date.now()) {
    await api.storage.session.remove(key); return;
  }
  // webNavigation is observational, not a blocking network API. A request may
  // already have begun. DNR handles explicit blocked domains before requests.
  const tab = await api.tabs.get(details.tabId);
  if (navigationEpochs.get(details.tabId) !== epoch) return;
  if (tab.url === warningUrl(details.url)) return;
  if (tab.pendingUrl && tab.pendingUrl !== details.url) return;
  await api.tabs.update(details.tabId, {url: warningUrl(details.url)});
}
function onNavigation(details) {
  if (details.frameId !== 0 || details.tabId < 0) return;
  const epoch = (navigationEpochs.get(details.tabId) || 0) + 1;
  navigationEpochs.set(details.tabId, epoch);
  navigate(details, epoch).catch(console.error);
}
api.webNavigation.onBeforeNavigate.addListener(onNavigation);
api.webNavigation.onHistoryStateUpdated.addListener(onNavigation);
api.webNavigation.onCommitted.addListener(d => {
  if (d.frameId === 0) settings().then(s => updateBadge(d.tabId, d.url, s)).catch(console.error);
});
api.tabs.onRemoved.addListener(id => { navigationEpochs.delete(id); api.storage.session.remove('bypass:' + id).catch(console.error); });
api.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) settingsCache = {...Sentinel.DEFAULTS, ...changes.settings.newValue};
});
function menus(){
  if(!api.contextMenus)return;
  const spec={id:'beacon-inspect',title:'Inspect link with URL Beacon',contexts:['link'],targetUrlPatterns:['http://*/*','https://*/*']};
  if(globalThis.browser)return api.contextMenus.removeAll().then(()=>api.contextMenus.create(spec));
  return new Promise(resolve=>api.contextMenus.removeAll(()=>{
    if(api.runtime.lastError){resolve();return;}
    api.contextMenus.create(spec,()=>{if(api.runtime.lastError)console.warn('URL Beacon menu unavailable.');resolve();});
  }));
}
async function start(){
  const s=await settings();await syncRules(s);await menus();
  await api.alarms.create('beacon-feed-update',{periodInMinutes:720,delayInMinutes:720});
  await BeaconFeed.update(s,api);
}
api.runtime.onInstalled.addListener(()=>{start().catch(console.error);});
api.runtime.onStartup.addListener(()=>{start().catch(console.error);});
api.alarms.onAlarm.addListener(alarm=>{if(alarm.name==='beacon-feed-update')settings().then(s=>BeaconFeed.update(s,api)).catch(console.error);});
api.contextMenus.onClicked.addListener(info=>{
  if(info.menuItemId!=='beacon-inspect')return;
  const r=Sentinel.analyze(info.linkUrl);
  if(r.url)api.tabs.create({url:api.runtime.getURL('inspect.html')+'#'+r.url,active:true}).catch(console.error);
});
// Chrome may discard alarms at restart/update. Recreate missing ones when the
// worker wakes; this is independent of any visited URL or its contents.
api.alarms.get('beacon-feed-update').then(a=>{if(!a)return api.alarms.create('beacon-feed-update',{periodInMinutes:720,delayInMinutes:1});}).catch(console.error);
const isExtensionPage = sender => !sender.tab || (sender.url || '').startsWith(api.runtime.getURL(''));
async function handle(message, sender) {
  if (!message || typeof message.type !== 'string') throw new Error('Invalid request.');
  const s = await settings();
  if (message.type === 'settings') return {settings: s};
  if (message.type === 'analyze') return {result: await analyzeURL(message.url, s, {linkText: message.linkText}), enabled: s.enabled};
  if (message.type === 'warn-link') {
    const r = await analyzeURL(message.url, s, {linkText: message.linkText});
    if (Sentinel.warningNeeded(r, s) && sender.tab) await api.tabs.create({url: warningUrl(r.url, r.displayMismatch ? message.linkText : ''), active: true});
    return {warned: Sentinel.warningNeeded(r, s)};
  }
  if (!isExtensionPage(sender)) throw new Error('This action is only available in extension pages.');
  if (message.type === 'save') return {settings: await saveSettings(message.settings)};
  if (message.type === 'continue') {
    if (!sender.tab || !(sender.url || '').startsWith(api.runtime.getURL('warning.html'))) throw new Error('Open the warning page first.');
    const r = Sentinel.analyze(message.url, s, {linkText: message.linkText});
    if (!r.url || r.blocked) throw new Error('Remove this domain from your blocked list before continuing.');
    await api.storage.session.set({['bypass:' + sender.tab.id]: {url: r.url, expires: Date.now() + 15000}});
    await api.tabs.update(sender.tab.id, {url: r.url}); return {ok: true};
  }
  throw new Error('Unknown request.');
}
api.runtime.onMessage.addListener((message, sender, respond) => {
  handle(message, sender).then(respond, e => respond({error: e.message})); return true;
});
