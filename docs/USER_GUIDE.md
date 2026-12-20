# URL Beacon 1.2.0

A free browser extension for a second look at unfamiliar links. Designed for everyday users: a simple result, a clearly displayed destination, and optional explanations. URL Beacon is a backup check, not a guarantee that a website is safe.

## Install

Extract the ZIP. In desktop Brave, open `brave://extensions`; in Chrome use `chrome://extensions`, or Edge `edge://extensions`. Enable Developer mode, choose **Load unpacked**, and select `url-beacon/dist/chromium` after running `npm run build` if the download does not contain a generated dist folder. Pin URL Beacon and reload your open web tabs.

Desktop Firefox 140+: open `about:debugging#/runtime/this-firefox`, choose Load Temporary Add-on, and select `url-beacon/dist/firefox/manifest.json`. Grant the requested site permissions. Temporary Firefox add-ons disappear after restart; permanent installation requires Mozilla signing. The included Firefox development package is not Mozilla-store-published or signed. Desktop unpacked extensions cannot be installed in Chrome/Brave on iOS.

### Update an existing installation and keep its settings

1. Export settings as a precaution (Settings → Advanced lists and backup).
2. Copy the **contents** of the new `url-beacon/dist/chromium` into the **same folder you originally selected with Load unpacked**, replacing the old files.
3. Click **Reload** on the existing entry at `brave://extensions` or `chrome://extensions`. Confirm version **1.2.0**. Keep this folder in place.
4. Reload open web tabs. Keeping the original folder and installed entry preserves browser-local settings. Loading a new folder as another extension creates a separate installation.

Existing saved settings and version-1 settings exports migrate automatically. The Firefox add-on ID and internal storage keys are retained for compatibility with the original URL Sentinel installation.

## Everyday use

- **Toolbar icon:** inspect the current page, or paste a link and click Check without opening it.
- **Right-click a link → Inspect link with URL Beacon:** opens a local results page. The destination is never visited or previewed by this action.
- **Hover over a link:** get a short finding for recognized or suspicious addresses. Local phishing-list results can appear after a brief background check.
- **Save important site:** save an address you already know is correct, such as your bank or email. Close lookalikes get warnings. Saving does not independently verify ownership, trust every subdomain, or disable risk checks. Remove a saved address using the same button or in Settings.
- **Why this result?:** optional, collapsed details show address recognition, lookalike checks, displayed-address comparison, and local phishing-list results. “Not checked” is distinct from “no match.” Download freshness appears here.
- **Pause:** stops automatic navigation/link warnings, manual block enforcement, and new feed downloads. Manually requested inspections can still use an already cached list. Switching off Automatic phishing-list updates in Settings disables feed matching too.
- **Warning page:** choose Leave this page to navigate to a blank page, or Continue once if you deliberately accept the risk. The continuation is limited to one exact normalized URL in one tab, expires after 15 seconds, and is consumed on the matching risky navigation.

Advanced controls are collapsed by default. Trust host skips local pattern checks for that host and subdomains; it does not override a manual block or a phishing-feed report. Block host applies to future top-level navigations. Domains you manually block cannot use Continue once; remove the matching entry first.

## Automatic, free phishing-list updates

No account, API key, manual download, subscription, or self-hosted server is needed. With protection enabled, URL Beacon downloads the same fixed **Phishing.Database** host list for everyone when first installed, at browser startup when due, and about every **12 hours** while the browser runs. Browser sleep, suspension, offline periods and provider failures can delay updates.

Fixed source:
`https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt`

The provider publishes this data under MIT; its full copyright and permission notice is bundled in `data/Phishing.Database-MIT.txt` in each runtime build. The upstream list is community-maintained and can contain false positives or stale reports. It is not a complete phishing or malware database.

**Your browsing URLs are never sent to this source.** GitHub receives the list-download request and ordinary connection metadata, including your IP address. Downloads omit credentials and referrers, contain no visited URL in their path/query/body, and refuse redirects. Checks against downloaded reports happen locally.

The download is currently about 11 MB, bounded to 25 MiB. The worker validates and normalizes data, ignores malformed/private-address entries, and atomically saves the result in extension-origin IndexedDB. It matches **exact hostnames and public IPv4 addresses**; a parent match does not automatically flag every subdomain, and this feed does not identify malicious URL paths on otherwise shared hosts. There is no DNR rule for the feed: feed warnings use the same navigation-observation mechanism as heuristics, plus cached hover results on clicks.

An interrupted or invalid update keeps the last good list. Repeated failed startup/install attempts are limited to at most once per hour; recurring refreshes remain 12-hourly. If there is no list yet, the UI says the check is unavailable. Lists older than **seven days** stop affecting verdicts until a valid refresh succeeds. Pattern checks remain available. The freshness indicator is the last successful download time, not the age of each source report.

Turning Automatic phishing-list updates off disables both future refreshes and use of the cached feed. No feed is bundled in the ZIP, so first-time feed checking needs internet, but requires no user work. There is no claim that an ordinary-looking address absent from the list is safe.

## How the local checks work

- Known, explicitly reviewed hostnames from eight starter brands can receive a separate identity match: Google, Microsoft, PayPal, Apple, Amazon, GitHub, Netflix and Dropbox. Sources and check dates are recorded in `extension/directory.js` and DIRECTORY.md. This is a small curated reference, not cryptographic ownership verification or a live certificate check.
- Arbitrary subdomains do not inherit a positive identity badge. A matched site may still host user content, malicious files or redirects. Unknown sites are not automatically suspicious.
- The complete pinned Public Suffix List, including private suffixes, identifies domain boundaries such as `example.co.uk` and tenant addresses such as `google.github.io`. Unlisted suffixes use its default rule and are labeled accordingly.
- Brand names, selected Cyrillic/Greek lookalikes, common digit substitutions, misleading `@` prefixes, raw public IPs, executable-looking paths, HTTP and other address patterns contribute warning signals. This is not comprehensive Unicode or malware detection.
- A close match to a protected brand or your saved site's domain raises the score to at least 60. Personal-domain tokens shorter than five characters are not compared, to reduce false alarms. Legitimate regional brand domains and affiliates may need an appropriate trust rule after you verify them.
- A visible complete domain or HTTP(S) URL pointing to a different hostname triggers a review. Generic prose, email labels, truncated text, paths alone and www-only differences are ignored. Legitimate tracking or sign-in redirects can also trigger a mismatch. Right-click inspection has no displayed-label context and marks that check as not assessed.
- A feed report sets high suspicion (100) with a source explanation. User-supplied manual blocks also score 100. Other weights are capped at 100. Scores are rule weights, **not probabilities** or an empirically measured detection rate.

Ranges: 0–24 no strong signals; 25–59 caution; 60–100 high suspicion. `www.google.com` can show an identity match with score 0; `www.go0Gle.com` gets a lookalike review even without login language. Neither a score of 0 nor a directory match proves a page is safe.

## Timing and limitations

Manual blocked domains use browser `declarativeNetRequest` redirect rules for HTTP(S) main-frame navigations. Browser-specific caches/service workers can limit network-rule coverage. Existing pages do not reload when rules change.

Heuristic and feed checks use link interception and observational `webNavigation` events. Typed addresses, redirects, forms, script navigation, keyboard activation, early clicks before settings/hover results load, context-menu opening and prefetching may start a network request before a warning appears. A cached positive hover can intercept a subsequent click; an uncached feed match may be caught only during navigation. This is not a network isolation boundary.

No automatic destination visits, URL expansion, file scanning, arbitrary page-content/credential inspection, certificate checks, domain-age lookups, DNS analysis, embedded-resource blocking, or sandbox execution are performed. Some browser/store pages prohibit content scripts. A new redirect destination is checked independently. Keep the browser's built-in phishing protection enabled.

## Privacy and storage

There is no browsing-history log, analytics, advertising, telemetry or scan submission. Settings are in `storage.local`; the public threat-list snapshot is in IndexedDB; continuation tokens are in `storage.session`. Hover results are cached briefly in the current page's memory (up to 64 URL/label combinations), not written to a history database.

Warning/inspection pages carry the inspected URL in their local fragment. Display-mismatch warnings additionally carry the URL-shaped displayed label in the local warning page query. These are not sent to the destination, but may remain in browser-managed session/history. Exported settings contain the domain lists you choose to export.

All code is packaged. Only `feed.js` may fetch, and only from the fixed provider path above. CSP permits that path and extension-local resources; no remote scripts are loaded, evaluated, or executed. Downloaded data is parsed as domain text, not code. There are no runtime package dependencies.

Permissions: `storage` for preferences; `tabs` for URLs/results/warnings; `webNavigation` for address changes; `declarativeNetRequestWithHostAccess` for manual domain blocks; `contextMenus` for right-click inspection; `alarms` for scheduled list refreshes; HTTP(S) site access for link checks and redirects. Site access is broad because the tool works across sites. Feed download privacy is distinct from visited-URL privacy.

## Advanced lists

Hostnames only, one per line; blank lines and `#` comments are ignored. Lists are case-normalized, IDN-normalized and deduplicated. Each preference list accepts at most 2,000 entries and 300 KB input. Public/private suffix-only entries such as `co.uk` and `github.io`, wildcards, URLs, ports, hosts-file rows and ad-block syntax are rejected. Invalid manual imports are rejected as a whole. Import/restore changes are staged until Save changes.

## Development and testing

Node.js 20+; no install is needed for core tests or the build:

```sh
npm test
npm run build
```

Builds are copied to `dist/chromium` and `dist/firefox`; the latter uses event background scripts instead of a Chromium service worker. PSL compilation uses pinned local source and makes no network requests.

Optional development-only integration dependencies:

```sh
npm install --no-save jsdom fake-indexeddb
npm run test:dom
npm run test:feed
```

These run actual page/content code against a simulated DOM, and the updater against mocked network responses plus an IndexedDB implementation. They do not verify browser networking, permissions or visual layout.

For live Chromium smoke checks:

```sh
npm install --no-save playwright
npx playwright install chromium
npm run test:browser
# Or CHROMIUM_PATH=/usr/bin/chromium npm run test:browser
```

Use Chromium/Chrome for Testing that supports command-line unpacked extensions. Fixtures use a loopback server and reserved test hostnames; the extension may separately try its normal fixed-source GitHub list refresh. Real browser execution remains unverified here because this workspace denies Chromium's required socket. See VALIDATION.md.

Manual tests: serve the folder using `python3 -m http.server 8000` and open `http://localhost:8000/tests/demo.html`. Check right-click inspection, saving/removing an important site, lookalikes, list downloads and freshness, offline restart, disabled updates, pause/resume and manual domain blocks. Do not use live phishing pages to test.

## License and provenance

Application code is MIT. The PSL and generated PSL data are MPL-2.0; its original source and license are bundled. Upstream PSL test vectors are CC0. Phishing.Database is credited with its MIT notice in THIRD_PARTY_NOTICES.md and each runtime package. No brand logos are included; names do not imply endorsement. No remote feed is bundled in this ZIP.
