(() => {
  const {$, api, send, render, message} = UI;
  let target = '';
  async function init() {
    const raw = location.hash.slice(1);
    const linkText = new URLSearchParams(location.search).get('label') || '';
    const r = (await send({type: 'analyze', url: raw, linkText})).result;
    if (!r.url) throw new Error('No valid destination. Use “Leave this page” to close this warning.');
    target = r.url; render(r); $('destination').textContent = target;
    if (r.blocked) {
      $('heading').textContent = 'This domain is on your blocked list.';
      $('intro').textContent = 'Your local domain rule stopped this navigation. Remove the matching entry in settings if you want to visit.';
      $('continue').hidden = true;
    } else $('continue').disabled = false;
  }
  $('continue').addEventListener('click', async () => {
    $('continue').disabled = true;
    try {await send({type: 'continue', url: target});} catch(e) {message(e.message, true); $('continue').disabled = false;}
  });
  $('leave').addEventListener('click', async () => {
    try {const tab = await api.tabs.getCurrent(); await api.tabs.update(tab.id, {url: 'about:blank'});} catch(e) {message(e.message, true);}
  });
  $('settings').addEventListener('click', () => api.runtime.openOptionsPage());
  init().catch(e => message(e.message, true));
})();
