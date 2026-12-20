/* Optional real Chromium smoke test. All test destinations resolve to loopback.
   npm install --no-save playwright
   CHROMIUM_PATH=/path/to/chromium npm run test:browser
   Or: npx playwright install chromium; npm run test:browser
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const {once} = require('node:events');
const {chromium} = require('playwright');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
execFileSync(process.execPath, [path.join(root, 'scripts/build.cjs')], {stdio: 'inherit'});
const counts = {};
const server = http.createServer((req, res) => {
  const host = req.headers.host.split(':')[0]; counts[host] = (counts[host] || 0) + 1;
  res.setHeader('Content-Type', 'text/html');
  res.end('<!doctype html><title>Local fixture</title><h1>Local test page</h1><a id="suspicious" href="http://paypal-login.test:' + server.address().port + '/login?x=1&amp;y=2">Review link</a>');
});
const tick = () => new Promise(r => setTimeout(r, 20));
async function until(fn, label) {
  const deadline = Date.now() + 7000;
  while (Date.now() < deadline) {if (await fn()) return; await tick();}
  throw new Error('Timed out: ' + label);
}
async function goto(page, url) {
  try {await page.goto(url);} catch (e) {if (!String(e).includes('ERR_ABORTED')) throw e;}
}
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'url-sentinel-test-'));
  let context;
  try {
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const port = server.address().port;
    const extension = path.join(root, 'dist/chromium');
    context = await chromium.launchPersistentContext(profile, {
      ...(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {channel:'chromium'}),
      headless: true, ignoreDefaultArgs:['--disable-extensions'],
      args:['--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP *.test 127.0.0.1', '--disable-extensions-except='+extension, '--load-extension='+extension]
    });
    const errors=[];
    context.on('weberror', e => errors.push(String(e.error())));
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const id = worker.url().split('/')[2];
    const base = 'chrome-extension://' + id + '/';
    const options = await context.newPage(); await options.goto(base+'options.html');
    await until(() => options.locator('#enabled').isChecked(), 'load settings');
    await options.locator('details.advanced').evaluate(el=>{el.open=true;});
    await options.locator('#blocked').fill('blocked.test'); await options.locator('#save').click();
    await options.locator('#message').filter({hasText:'Saved.'}).waitFor();
    const rules=await worker.evaluate(()=>chrome.declarativeNetRequest.getDynamicRules());
    assert.deepEqual(rules[0].condition.requestDomains,['blocked.test']);
    const blocked = await context.newPage(); await goto(blocked, 'http://blocked.test:'+port+'/secret?a=1&b=2');
    await until(() => blocked.url().startsWith(base+'warning.html#'), 'native block redirect');
    await blocked.getByRole('heading', {name:'This domain is on your blocked list.'}).waitFor();
    assert.equal(counts['blocked.test'] || 0, 0, 'native rule must stop the origin request');
    assert.ok((await blocked.locator('#destination').textContent()).includes('?a=1&b=2'));
    assert.equal(await blocked.locator('#continue').isVisible(), false);
    console.log('PASS native blocklist redirect, original query, zero origin requests');
    // Host-bound matching: an unrelated suffix must not match the block rule.
    const boundary = await context.newPage(); await goto(boundary, 'http://notblocked.test:'+port+'/');
    assert.equal(await boundary.title(), 'Local fixture');
    const source=await context.newPage(); await source.goto('http://normal.test:'+port+'/');
    await source.waitForFunction(()=>document.readyState==='complete');
    // Wait for content-script settings, without contacting any public destination.
    await source.locator('#suspicious').hover();
    await until(()=>source.locator('body > div').count().then(n=>n>0), 'hover warning');
    const warningPromise=context.waitForEvent('page');
    await source.locator('#suspicious').click(); const warning=await warningPromise;
    await warning.waitForURL(base+'warning.html#**');
    await warning.locator('#continue:not([disabled])').waitFor();
    assert.equal(counts['paypal-login.test'] || 0,0,'intercepted click must not contact destination');
    await warning.locator('#continue').click();
    await warning.waitForURL('http://paypal-login.test:'+port+'/**');
    await until(()=>warning.title().then(t=>t==='Local fixture'),'continue once reaches destination');
    await goto(warning, 'http://normal.test:'+port+'/');
    await goto(warning, 'http://paypal-login.test:'+port+'/login?x=1&y=2');
    await until(()=>warning.url().startsWith(base+'warning.html#'),'bypass is consumed');
    console.log('PASS link interception and exact-URL one-time bypass');
    const popup=await context.newPage(); await popup.goto(base+'popup.html');
    await popup.locator('#url').fill('https://paypal-login.example/verify');
    await popup.locator('#check-form button').click();
    await popup.getByRole('heading',{name:'High suspicion',exact:true}).waitFor();
    assert.equal(await popup.locator('#score').textContent(),'60');
    await popup.locator('details.advanced').evaluate(el=>{el.open=true;});
    await popup.locator('#trust').click();
    await popup.getByRole('heading',{name:'Trusted by you',exact:true}).waitFor();
    console.log('PASS popup URL inspection and trust rules');
    await popup.locator('#url').fill('https://www.google.com/');
    await popup.locator('#check-form button').click();
    await until(()=>popup.locator('#identity-title').textContent().then(t=>t==='Known Google domain match'),'Google identity match');
    assert.equal(await popup.locator('#hostname strong').textContent(),'google.com');
    await popup.locator('#url').fill('https://www.go0Gle.com/');
    await popup.locator('#check-form button').click();
    await popup.getByRole('heading',{name:'High suspicion',exact:true}).waitFor();
    assert.ok((await popup.locator('#comparison').textContent()).includes('google.com'));
    console.log('PASS official identity and no-login lookalike review');

    await options.reload(); await until(()=>options.locator('#enabled').isChecked(),'reload settings');
    await options.locator('#enabled').uncheck(); await options.locator('#save').click();
    await options.locator('#message').filter({hasText:'Saved.'}).waitFor();
    assert.equal((await worker.evaluate(()=>chrome.declarativeNetRequest.getDynamicRules())).length,0);
    await goto(blocked,'http://blocked.test:'+port+'/');
    assert.equal(await blocked.title(),'Local fixture');
    console.log('PASS pause removes native rules');
    assert.deepEqual(errors,[]);
    console.log('All Chromium smoke checks passed.');
  } finally {
    if(context) await context.close();
    server.close(); fs.rmSync(profile,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
