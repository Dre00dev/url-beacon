// Curated identity evidence, separate from heuristic exemptions and user trust.
// Only exact reviewed hosts receive a positive identity match. No automatic
// approval of arbitrary subdomains, user uploads, files, or page contents.
globalThis.BeaconDirectory = Object.freeze({
  version: '2026-11-12',
  entries: [
    {brand: 'Google', token: 'google', domain: 'google.com', hosts: ['google.com','www.google.com','accounts.google.com'], source: 'https://www.google.com/', checked: '2026-11-12'},
    {brand: 'Microsoft', token: 'microsoft', domain: 'microsoft.com', hosts: ['microsoft.com','www.microsoft.com'], source: 'https://www.microsoft.com/', checked: '2026-11-12'},
    {brand: 'PayPal', token: 'paypal', domain: 'paypal.com', hosts: ['paypal.com','www.paypal.com'], source: 'https://www.paypal.com/', checked: '2026-11-12'},
    {brand: 'Apple', token: 'apple', domain: 'apple.com', hosts: ['apple.com','www.apple.com'], source: 'https://www.apple.com/', checked: '2026-11-12'},
    {brand: 'Amazon', token: 'amazon', domain: 'amazon.com', hosts: ['amazon.com','www.amazon.com'], source: 'https://www.amazon.com/', checked: '2026-11-12'},
    {brand: 'GitHub', token: 'github', domain: 'github.com', hosts: ['github.com','www.github.com'], source: 'https://github.com/', checked: '2026-11-12'},
    {brand: 'Netflix', token: 'netflix', domain: 'netflix.com', hosts: ['netflix.com','www.netflix.com'], source: 'https://www.netflix.com/', checked: '2026-11-12'},
    {brand: 'Dropbox', token: 'dropbox', domain: 'dropbox.com', hosts: ['dropbox.com','www.dropbox.com'], source: 'https://www.dropbox.com/', checked: '2026-11-12'}
  ]
});
