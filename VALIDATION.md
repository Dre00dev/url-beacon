# URL Beacon 1.2.0 — delivery validation

Date: November 12, 2026 (America/New_York; November 13 UTC).

## Passed

- `npm test`: **77 automated tests passed, 0 failed**, Node.js v24.22.1. Includes heuristic/domain identity/PSL tests, preference migration, personal saved-site lookalikes, reported-feed verdicts, message authorization, manual network-rule generation/removal, one-time bypass, stale-navigation cancellation, context-menu actions, alarm registration, source/CSP and package checks.
- `npm run build`: Chromium and Firefox folders generated, including the background feed module and local inspection page. Pinned PSL compiled to 10,419 rules. Upstream public-suffix test vectors pass.
- `npm run test:dom`: **6 simulated DOM integration scenarios passed**: popup identity/lookalikes; saved-site toggle and collapsed advanced details; warning evidence; known-domain hover and misleading-label interception; local right-click inspection page with optional feed freshness; settings for protected sites and automatic updates. Uses actual extension page/content scripts with mocked browser APIs and jsdom.
- `npm run test:feed`: **5 simulated updater/storage integration scenarios passed**: fixed-source download and exact-host matching; refresh interval/offline fallback/backoff; IndexedDB persistence across worker replacement; seven-day expiry/disabled status; no refresh requests while paused/disabled. Uses the actual feed module with mocked fetch responses and fake-indexeddb.
- Independently fetched the live fixed upstream source and its MIT license through HTTPS. The 11,023,128-byte source file was parsed and validated by the production parser, accepting **391,446 exact host/public-IPv4 entries** in approximately 2.1 seconds on the build host. Malformed/private/suffix-only entries were filtered. No reported destination was visited or resolved. The source snapshot is not bundled.

## Not verified here

Live Chromium/Brave/Firefox execution remains unverified for this release. Prior Chromium startup attempts in this workspace were denied by the host's process-singleton socket restriction (`socket() failed: Operation not permitted`), before extension loading. Simulated DOM/IndexedDB and mocked browser APIs do not establish actual permission, CSP enforcement, alarm scheduling, context-menu placement, IndexedDB quota or visual-layout behavior in a browser. A live HTTPS source fetch and parser check do not replace a browser end-to-end feed update test.

No live malware URLs were visited. No precision/recall, malware-corpus benchmark, universal Unicode-confusable coverage, cryptographic organization-ownership verification, browser-store submission or signing is claimed.

Use TESTING.md before a public release. Downloaded community reports are not guaranteed complete, current or correct. Browser-integrated phishing protection should remain enabled.

## December 19, 2026 local review

- Re-ran `npm test` with Node.js v24.24.0: 77 passed, 0 failed.
- Re-ran `npm run build`: both Chromium and Firefox builds generated; 10,419 PSL rules compiled.
- Reviewed source, manifests, feed parsing, and package contents; a basic pattern scan found no obvious embedded credentials. This is not a comprehensive security audit.
- Did not rerun optional simulated DOM/feed integration or live browser smoke tests.
