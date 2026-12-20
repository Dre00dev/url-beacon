# Third-party notices

Project application code is MIT licensed. The following bundled data has separate terms.

## Public Suffix List — MPL-2.0

Source: https://publicsuffix.org/list/public_suffix_list.dat

Snapshot version: 2026-11-11_17-18-20_UTC; commit 529030148729033bc6c30dbb05753b805a7d2155. Retrieved November 12, 2026 (America/New_York).

Original source, including notices: `extension/data/public_suffix_list.dat`. Generated ASCII-normalized runtime data: `extension/psl-data.js`. The generator is `scripts/compile-psl.cjs`.

The PSL source and generated data are covered by Mozilla Public License 2.0, not the project MIT license. Full text is provided in `licenses/MPL-2.0.txt` and in each runtime build at `data/MPL-2.0.txt`. The original source is packaged with each runtime build. Application code remains separately licensed.

## Upstream PSL test vectors — CC0

Source: https://github.com/publicsuffix/list/blob/master/tests/test_psl.txt

Copied without alteration to `tests/psl-upstream.txt`, retaining its public-domain dedication and CC0 link.

No third-party brand logos or threat-feed snapshot is bundled. Brand names identify the domain comparisons and do not imply endorsement.


## Phishing.Database — MIT

The automatic updater obtains the public host list directly from https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt . No feed snapshot is bundled in this archive. Copyright and permission notices from the upstream MIT license are included in `licenses/Phishing.Database-MIT.txt` and each runtime build at `data/Phishing.Database-MIT.txt`.

Source and license reviewed November 12, 2026 (America/New_York): https://github.com/Phishing-Database/Phishing.Database and https://github.com/Phishing-Database/Phishing.Database/blob/master/LICENSE .

The community reports can be wrong, incomplete or stale. The extension normalizes and validates the downloaded text, excludes private/local IPv4 addresses, and performs exact-host/public-IPv4 matching locally. Cached lists are not treated as fresh indefinitely. No browsing URL is submitted to the provider.
