# Security policy

URL Beacon is a supplementary phishing-awareness tool, not a network security boundary or a guarantee that a destination is safe.

## Reporting suspected vulnerabilities

For a vulnerability that could expose browsing data, allow unauthorized privileged actions, or undermine protection, use GitHub's private vulnerability reporting feature if enabled. If it is unavailable, open an issue asking for a private contact method **without** including sensitive details, active malicious links or exploit payloads.

Include the extension/browser version, a description of the affected behavior, reproduction steps using harmless fixtures, expected and observed results, and any relevant redacted logs. Do not submit browsing history, credentials, real production URLs or personal data.

## Trust boundaries

- Website content is untrusted. The content script communicates with the extension background worker; settings and continuation operations have message authorization checks.
- Threat-feed data is untrusted input, fetched from one fixed HTTPS source and parsed as domain text. The integrity guarantees depend on the upstream service and HTTPS transport; no independently signed feed is verified.
- The extension uses broad HTTP(S) site access to inspect links, observe navigation and enforce user-configured blocks. The manifest limits extension-page connections and script execution.
- Analysis does not submit visited URLs to the feed provider. URLs shown in local warning/inspection pages may be retained by the browser's own history/session handling.
- Local browser compromise, malicious extensions, provider compromise, and the failure modes of asynchronous navigation warnings are outside the guarantees of the tool.

## Safe testing

Use the included synthetic fixtures and reserved test domains, not real phishing destinations. For validation instructions, see TESTING.md and VALIDATION.md.
