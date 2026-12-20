const {test} = require('node:test');
const assert = require('node:assert/strict');
const {analyze, DEFAULTS, parseList, normalizeHost, validateSettings, warningNeeded} = require('../extension/engine.js');
const has = (r, id) => r.reasons.some(x => x.id === id);
test('ordinary HTTPS is low, without claiming safety', () => {
  const r = analyze('https://example.com/articles?campaign=security');
  assert.equal(r.level, 'low'); assert.equal(r.score, 0);
});
test('non-HTTP, invalid, enormous, and non-string input are not inspected', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'chrome://extensions', 'not a url', 'https://' + 'a'.repeat(33000), null, {}]) {
    assert.equal(analyze(url).level, 'unsupported');
  }
});
test('credentials are not mistaken for a trusted destination', () => {
  const r = analyze('https://paypal.com@evil.example/login', {...DEFAULTS, trusted: ['paypal.com']});
  assert.equal(r.hostname, 'evil.example'); assert.equal(r.trusted, false); assert.ok(has(r, 'userinfo'));
});
test('brand plus login is high suspicion', () => {
  const r = analyze('https://paypal-login.example/verify');
  assert.equal(r.level, 'high'); assert.equal(r.score, 60);
});
test('near-spelling brand names are detected', () => assert.equal(analyze('https://paypa1.example/login').level, 'high'));
test('brand in deceptive subdomain is detected', () => assert.equal(analyze('https://paypal.com.evil.example/login').level, 'high'));
test('official names and their real subdomains are exempt only from brand rule', () => {
  for (const u of ['https://paypal.com/login', 'https://accounts.google.com/login', 'https://login.microsoftonline.com/', 'https://www.google.co.uk']) assert.equal(analyze(u).score, 0, u);
  assert.ok(has(analyze('http://paypal.com/login'), 'http'));
});
test('brand name in path or query alone does not trigger impersonation', () => {
  assert.equal(analyze('https://example.com/guides/paypal-login?next=google').score, 0);
});
test('domain matching requires a label boundary', () => {
  const s = {...DEFAULTS, blocked: ['evil.example']};
  assert.equal(analyze('https://evil.example/', s).blocked, true);
  assert.equal(analyze('https://sub.evil.example/', s).blocked, true);
  assert.equal(analyze('https://notevil.example/', s).blocked, false);
  assert.equal(analyze('https://evil.example.other.test/', s).blocked, false);
});
test('case and trailing dot cannot evade a list', () => assert.ok(analyze('https://EVIL.EXAMPLE./', {...DEFAULTS, blocked: ['evil.example']}).blocked));
test('block always wins over trust', () => {
  const r = analyze('https://sub.evil.example/', {...DEFAULTS, trusted: ['evil.example'], blocked: ['sub.evil.example']});
  assert.equal(r.blocked, true); assert.equal(r.trusted, false); assert.equal(r.score, 100);
});
test('trust bypasses heuristics and includes subdomains', () => {
  const r = analyze('https://sub.paypal-login.example/', {...DEFAULTS, trusted: ['paypal-login.example']});
  assert.equal(r.level, 'trusted'); assert.equal(r.score, 0);
});
test('public IP addresses score but private development URLs avoid HTTP/IP penalties', () => {
  assert.ok(has(analyze('http://8.8.8.8/'), 'ip'));
  for (const u of ['http://localhost:8000', 'http://127.0.0.1', 'http://192.168.1.1', 'http://10.1.1.1', 'http://172.16.0.1', 'http://[::1]']) assert.equal(analyze(u).score, 0, u);
  assert.ok(has(analyze('http://172.32.0.1'), 'ip'));
});
test('numeric and hexadecimal IPv4 forms normalize before checking', () => assert.ok(has(analyze('http://0x08080808/'), 'ip')));
test('IDN is a weak signal, not an automatic malicious verdict', () => {
  const r = analyze('https://例子.测试/'); assert.ok(has(r, 'idn')); assert.equal(r.level, 'low');
});
test('shortened URLs are not expanded or declared malicious', () => {
  const r = analyze('https://bit.ly/abc'); assert.ok(has(r, 'shortener')); assert.equal(r.level, 'low');
});
test('executable extensions are checked in the path, not in query text', () => {
  assert.ok(has(analyze('https://example.com/installer.exe?download=1'), 'download'));
  assert.equal(has(analyze('https://example.com/?name=installer.exe'), 'download'), false);
});
test('external redirect parameters are weak signals and not followed', () => {
  assert.ok(has(analyze('https://example.com/?next=https%3A%2F%2Felsewhere.example%2Fx'), 'redirect'));
  assert.equal(has(analyze('https://example.com/?next=https://example.com/a'), 'redirect'), false);
});
test('nested URL encoding is detected', () => assert.ok(has(analyze('https://example.com/%252fhello'), 'encoding')));
test('long subdomain chains are weak signals', () => assert.ok(has(analyze('https://a.b.c.d.e.example.com/'), 'subdomains')));
test('scores are bounded at 100', () => {
  assert.equal(analyze('http://user@paypal-login.evil.example:80/a.exe', {...DEFAULTS, blocked: ['evil.example']}).score, 100);
});
test('warnings obey pause and high-warning settings, while blocks take priority', () => {
  const high = analyze('https://paypal-login.example/');
  assert.ok(warningNeeded(high, DEFAULTS));
  assert.equal(warningNeeded(high, {...DEFAULTS, enabled: false}), false);
  assert.equal(warningNeeded(high, {...DEFAULTS, warnHigh: false}), false);
  const blocked = analyze('https://evil.example', {...DEFAULTS, blocked: ['evil.example']});
  assert.ok(warningNeeded(blocked, {...DEFAULTS, warnHigh: false}));
});
test('plain lists normalize, deduplicate, ignore comments, and handle IDNs', () => {
  assert.deepEqual(parseList('# comment\r\nEVIL.example.\r\nevil.example\n例子.测试'), ['evil.example', 'xn--fsqu00a.xn--0zwm56d']);
});
test('lists reject URLs, wildcards, hosts rows, ambiguous values and malformed labels', () => {
  for (const value of ['https://example.com', '*.example.com', 'example.com/path', 'example.com:80', 'example.com?q=1', '0.0.0.0 evil.example', 'x@evil.example', '-bad.example', 'bad..example', 'a'.repeat(64)+'.example']) assert.throws(() => normalizeHost(value), undefined, value);
});
test('list size limits and malformed settings are rejected atomically', () => {
  assert.throws(() => parseList('a'.repeat(300001)));
  assert.throws(() => parseList(Array.from({length:2001}, (_,i)=>i+'.example').join('\n')));
  assert.throws(() => validateSettings({...DEFAULTS, enabled: 'true'}));
  assert.throws(() => validateSettings({...DEFAULTS, blocked: ['good.example', 'bad/entry']}));
  assert.throws(() => validateSettings({...DEFAULTS, trusted: [null]}));
  assert.deepEqual(validateSettings(DEFAULTS), DEFAULTS);
});
