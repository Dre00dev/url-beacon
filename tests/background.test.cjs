const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function setup() {
  const events = {}, data = {}, session = {}, calls = {rules: [], updates: [], creates: [], menus:[], alarms:[],feedUpdates:[]};
  let failRules = false;
  const event = key => ({addListener(fn) {events[key] = fn;}});
  const api = {
    alarms:{async get(){return {name:'beacon-feed-update'};},async create(name,options){calls.alarms.push({name,...options});},onAlarm:event('alarm')},
    contextMenus:{removeAll(cb){cb();},create(value,cb){calls.menus.push(value);cb();},onClicked:event('contextMenu')},
    storage: {local: {async get() {return data;}, async set(val) {Object.assign(data, val);}},
      session: {async get(key) {return {[key]:session[key]};}, async set(val) {Object.assign(session,val);}, async remove(key) {delete session[key];}}, onChanged: event('storage')},
    tabs: {async query() {return [];}, async get(id) {return {id};}, async update(id, value) {calls.updates.push({id, ...value});}, async create(value) {calls.creates.push(value);}, onRemoved: event('removed')},
    action: {async setBadgeText() {}, async setBadgeBackgroundColor() {}, async setTitle() {}},
    declarativeNetRequest: {async updateDynamicRules(r) {if (failRules) throw new Error('rule failure'); calls.rules.push(r);}},
    runtime: {getURL: s => 'chrome-extension://sentinel/' + s, onMessage: event('message'), onInstalled: event('installed'), onStartup: event('startup')},
    webNavigation: {onBeforeNavigate: event('navigate'), onHistoryStateUpdated: event('history'), onCommitted: event('commit')}
  };
  let feedMatch=false;
  const feed={async inspect(host,enabled){return {source:'Phishing.Database',status:enabled?'ready':'disabled',match:enabled&&feedMatch,checkedAt:Date.now(),count:100};},async update(s){calls.feedUpdates.push(s);}};
  const ctx = vm.createContext({chrome: api, URL, console, Date,BeaconFeed:feed});
  for (const file of ['psl-data.js','directory.js','identity.js','engine.js','background.js']) vm.runInContext(fs.readFileSync(require.resolve('../extension/'+file), 'utf8'), ctx);
  const send = (m, sender = {url:'chrome-extension://sentinel/options.html'}) => new Promise(resolve => events.message(m, sender, resolve));
  return {send, calls, data, session, events, api, setFeedMatch(v){feedMatch=v;},failRules(value) {failRules=value;}};
}
test('settings save installs a single native main-frame rule', async () => {
  const t = setup(); const {settings} = await t.send({type:'settings'});
  const r = await t.send({type:'save', settings:{...settings, blocked:['evil.example']}});
  assert.equal(r.error, undefined); assert.equal(t.calls.rules[0].addRules.length, 1);
  assert.equal(t.calls.rules[0].addRules[0].action.redirect.regexSubstitution, 'chrome-extension://sentinel/warning.html#\\0');
  assert.equal(t.calls.rules[0].addRules[0].condition.resourceTypes[0], 'main_frame');
});
test('pause removes network rules', async () => {
  const t=setup(); const {settings}=await t.send({type:'settings'});
  await t.send({type:'save',settings:{...settings,enabled:false,blocked:['evil.example']}});
  assert.equal(t.calls.rules[0].addRules.length,0);
});
test('content scripts cannot change settings or mint bypass tokens', async () => {
  const t=setup(); const sender={tab:{id:2},url:'https://example.com/'};
  assert.match((await t.send({type:'save',settings:{}},sender)).error,/only available/);
  assert.match((await t.send({type:'continue',url:'https://example.com'},sender)).error,/only available/);
});
test('invalid list leaves settings and network rules untouched', async () => {
  const t=setup(); const {settings}=await t.send({type:'settings'});
  const r=await t.send({type:'save',settings:{...settings,blocked:['https://bad.example']}});
  assert.ok(r.error); assert.equal(t.calls.rules.length,0); assert.equal(t.data.settings,undefined);
});
test('network-rule error does not persist new settings', async () => {
  const t=setup(); const {settings}=await t.send({type:'settings'}); t.failRules(true);
  assert.match((await t.send({type:'save',settings:{...settings,blocked:['evil.example']}})).error,/rule failure/);
  assert.equal(t.data.settings,undefined);
});
test('continue is exact-URL, session-local and refused for blocked hosts', async () => {
  const t=setup(); const sender={tab:{id:4},url:'chrome-extension://sentinel/warning.html#https://paypal-login.example/'};
  assert.equal((await t.send({type:'continue',url:'https://paypal-login.example/'},sender)).ok,true);
  assert.equal(t.session['bypass:4'].url,'https://paypal-login.example/');
  assert.ok(t.session['bypass:4'].expires>Date.now());
  const {settings}=await t.send({type:'settings'});
  await t.send({type:'save',settings:{...settings,blocked:['paypal-login.example']}});
  assert.match((await t.send({type:'continue',url:'https://paypal-login.example/'},sender)).error,/blocked list/);
});
const flush = () => new Promise(resolve => setImmediate(resolve));
test('heuristic navigation preserves query and fragment in warning URL', async () => {
  const t=setup();
  t.events.navigate({tabId:3,frameId:0,url:'https://paypal-login.example/a?x=1&y=2#part'});
  await flush();
  assert.equal(t.calls.updates[0].url,'chrome-extension://sentinel/warning.html#https://paypal-login.example/a?x=1&y=2#part');
});
test('subframe and ordinary navigations do not open warnings', async () => {
  const t=setup();
  t.events.navigate({tabId:3,frameId:1,url:'https://paypal-login.example/'});
  t.events.navigate({tabId:4,frameId:0,url:'https://example.com/'});
  await flush(); assert.equal(t.calls.updates.length,0);
});
test('one-time navigation bypass is consumed and does not suppress a repeat', async () => {
  const t=setup(); const url='https://paypal-login.example/';
  t.session['bypass:8']={url,expires:Date.now()+15000};
  t.events.navigate({tabId:8,frameId:0,url}); await flush();
  assert.equal(t.calls.updates.length,0); assert.equal(t.session['bypass:8'],undefined);
  t.events.navigate({tabId:8,frameId:0,url}); await flush();
  assert.equal(t.calls.updates.length,1);
});
test('expired or different-URL bypass cannot suppress a warning', async () => {
  for(const token of [{url:'https://paypal-login.example/',expires:Date.now()-1},{url:'https://paypal-login.example/other',expires:Date.now()+15000}]) {
    const t=setup(); t.session['bypass:8']=token;
    t.events.navigate({tabId:8,frameId:0,url:'https://paypal-login.example/'}); await flush();
    assert.equal(t.calls.updates.length,1);
  }
});
test('a newer navigation cancels an obsolete heuristic redirect', async () => {
  const t=setup();
  t.events.navigate({tabId:8,frameId:0,url:'https://paypal-login.example/'});
  t.events.navigate({tabId:8,frameId:0,url:'https://example.com/'});
  await flush(); assert.equal(t.calls.updates.length,0);
});
test('link warnings require high suspicion or a blocked host', async () => {
  const t=setup(); const sender={tab:{id:2},url:'https://example.com/'};
  assert.equal((await t.send({type:'warn-link',url:'https://example.com'},sender)).warned,false);
  assert.equal((await t.send({type:'warn-link',url:'https://paypal-login.example/'},sender)).warned,true);
  assert.equal(t.calls.creates.length,1);
});
test('closing a tab deletes its session-local bypass', async () => {
  const t=setup(); t.session['bypass:8']={url:'https://paypal-login.example/',expires:Date.now()+15000};
  t.events.removed(8); await flush(); assert.equal(t.session['bypass:8'],undefined);
});
test('link label evidence is reanalyzed and carried to the local warning page',async()=>{
  const t=setup();const sender={tab:{id:2},url:'https://source.example/'};
  const r=await t.send({type:'warn-link',url:'https://elsewhere.example/?a=1&b=2',linkText:'www.google.com'},sender);
  assert.equal(r.warned,true);
  const warning=new URL(t.calls.creates[0].url);
  assert.equal(warning.searchParams.get('label'),'www.google.com');
  assert.equal(warning.hash,'#https://elsewhere.example/?a=1&b=2');
  const shown=await t.send({type:'analyze',url:warning.hash.slice(1),linkText:warning.searchParams.get('label')});
  assert.equal(shown.result.level,'high');assert.equal(shown.result.displayMismatch.actualHost,'elsewhere.example');
});
test('right-click inspection opens only a local results page, never the destination',async()=>{
  const t=setup();t.events.contextMenu({menuItemId:'beacon-inspect',linkUrl:'https://example.com/a?b=1#section'});await flush();
  assert.equal(t.calls.creates[0].url,'chrome-extension://sentinel/inspect.html#https://example.com/a?b=1#section');
  assert.equal(t.calls.updates.length,0);
  t.events.contextMenu({menuItemId:'beacon-inspect',linkUrl:'javascript:alert(1)'});await flush();assert.equal(t.calls.creates.length,1);
});
test('installation creates one link menu, recurring update schedule and kicks off a refresh',async()=>{
  const t=setup();t.events.installed();await flush();
  assert.equal(t.calls.menus.length,1);assert.equal(t.calls.menus[0].contexts[0],'link');
  assert.equal(t.calls.alarms[0].periodInMinutes,720);assert.equal(t.calls.feedUpdates.length,1);
});
test('alarm initiates a fixed-source refresh independent of page URLs',async()=>{
  const t=setup();t.events.alarm({name:'beacon-feed-update'});await flush();
  assert.equal(t.calls.feedUpdates.length,1);assert.equal(t.calls.creates.length,0);
});
test('locally matched feed reports affect popup and navigation even for trusted sites',async()=>{
  const t=setup();const {settings}=await t.send({type:'settings'});
  await t.send({type:'save',settings:{...settings,trusted:['example.com']}});t.setFeedMatch(true);
  const {result}=await t.send({type:'analyze',url:'https://example.com/'});
  assert.equal(result.level,'high');assert.equal(result.trusted,false);assert.equal(result.feed.match,true);
  t.events.navigate({tabId:4,frameId:0,url:'https://example.com/'});await flush();
  assert.equal(t.calls.updates.length,1);
});
