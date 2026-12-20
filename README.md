# URL Beacon

<img src="extension/icons/128.png" alt="URL Beacon icon" width="80" align="right">

**Local-first phishing detection and explainable URL analysis for desktop browsers.**

URL Beacon helps people make better decisions about unfamiliar links by combining local URL heuristics, domain identity checks, and a cached phishing-intelligence feed. It is designed to complement browser security protections without submitting browsing URLs to a remote scanning service.

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/url-beacon-%E2%80%94-local-url-de/fpcjhmclmonlbikfmpoagflhlcfjophm) · [User guide](docs/USER_GUIDE.md) · [Testing](TESTING.md) · [Security and limitations](SECURITY.md)

## Security problem

Phishing links can look legitimate at a glance, using similar domain names, deceptive subdomains, Unicode lookalikes or misleading link labels. Remote URL reputation services can also expose sensitive browsing context. URL Beacon provides an additional, local-first layer of decision support with visible reasons for warnings.

## Features

| Capability | Implementation |
| --- | --- |
| URL risk analysis | Rule-based scoring for deceptive domains, selected Unicode confusables, misleading credentials, suspicious URL patterns and visible-link/destination mismatch |
| Domain identity | Pinned Public Suffix List for registrable-domain boundaries, an explicitly curated eight-brand host directory, and user-defined important sites |
| Threat intelligence | Automatic fixed-source Phishing.Database updates; exact host and public IPv4 matches against a local cache |
| Explainable warnings | Reasons, confidence limitations, source freshness and a distinction between unchecked and unmatched results |
| Browser integration | Toolbar, right-click inspection, link hover, navigation warnings and user-configured domain blocks |
| Privacy | No browsing URL submissions or analytics; local preferences, feed storage and session-scoped warning-bypass state |

The score is a heuristic weight, **not a probability or a measured detection rate**. An unflagged link is not proof of safety.

## Architecture

```mermaid
flowchart TD
    U["Browser interaction: toolbar, link or navigation"] --> D["URL parsing and normalization"]
    D --> H["Local heuristic scoring"]
    D --> I["Domain identity and Public Suffix List"]
    H --> R["Combined risk assessment"]
    I --> R
    T["Fixed public phishing feed"] --> V["Bounded download and validation"]
    V --> C["IndexedDB: last good snapshot"]
    C --> R
    R --> W["Explainable result or warning"]
    B["User block list"] --> N["Native navigation rule"]
    N --> W
```

### Security engineering decisions

- **Local analysis:** URL parsing, identity matching and risk scoring take place in the extension. Only the fixed feed module makes a network request; visited URLs are not included in that request.
- **Threat-data validation:** Updates are bounded to 25 MiB, parsed as domain text, normalized and deduplicated. Format checks reject suspicious or malformed feeds. The last good snapshot remains available after an unsuccessful refresh; snapshots older than seven days stop affecting verdicts.
- **Permission and message controls:** Extension pages use a restricted content-security policy; privileged settings and warning-continuation actions are checked by the background worker.
- **Layered warning behavior:** Explicit user blocks use native browser navigation rules, while heuristics and feed checks use navigation observation and link analysis. A deliberately accepted heuristic warning allows a short-lived, exact-URL continuation in the current tab.
- **Privacy tradeoffs:** Broad HTTP(S) site permissions are needed for cross-site link inspection. The feed provider sees ordinary connection metadata, and warning URLs can remain in local browser-managed session/history.

## Repository structure

| Path | Purpose |
| --- | --- |
| `extension/` | WebExtension source: scoring, identity, threat-feed updater, background and UI |
| `scripts/` | Offline PSL generation and browser-specific packaging |
| `tests/` | Automated unit, package, simulated integration and browser smoke tests |
| `docs/USER_GUIDE.md` | Installation, behavior, configuration and full technical details |
| `LICENSE`, `THIRD_PARTY_NOTICES.md` | Application license and bundled-data provenance |

## Build and test

Requires Node.js 20 or later. No runtime package dependencies; core tests and builds require no npm installation.

```bash
npm test
npm run build
```

The build creates `dist/chromium` and `dist/firefox`. See the [user guide](docs/USER_GUIDE.md) for loading unpacked development builds. Firefox temporary-add-on support is included, not a claim of Mozilla store publication.

### Validation

**77 automated tests passed** in a local Node.js 24.24.0 run on December 19, 2026, covering detection rules, domain boundaries, feed parsing, settings migration, message authorization, blocked-domain rules, warning behavior and package controls. Both browser builds also generated successfully.

Earlier project validation documented additional simulated DOM and IndexedDB scenarios. Those and live browser execution were not rerun during the December review. The original evidence and limits are in [VALIDATION.md](VALIDATION.md).

## Limitations

- Reputation lists may be incomplete, inaccurate or stale; an initial download requires connectivity.
- The feed matches exact hosts/public IPv4, not individual malicious paths on shared domains.
- Heuristic and feed warnings are not a guaranteed pre-request network block; navigation may begin before a warning.
- This project does not expand URLs, visit suspicious destinations, scan files, perform sandbox analysis, or verify organizational identity cryptographically.
- Keep the browser's built-in phishing protections enabled.

See [SECURITY.md](SECURITY.md) for responsible reporting and trust boundaries.

## License

Application code: MIT. Public Suffix List data: MPL-2.0. The Phishing.Database source is credited under its MIT license, and its live list is not bundled. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
