(() => {
  const {$, api, send, render, message} = UI;
  let current, settings;
  let currentLabel = '';
  function controls() {
    $('status').textContent = settings.enabled ? '● Local protection active' : '○ Protection paused';
    $('pause').textContent = settings.enabled ? 'Pause' : 'Resume';
    $('trust').disabled = !current?.hostname || current.blocked || current.trusted;
    $('block').disabled = !current?.hostname || current.blocked;
    const saved=!!current?.savedSite;
    $('protect').textContent=saved?'Remove saved site':'Save important site';
    $('protect').disabled=!current?.identity?.domain || (!saved&&current.level!=='low'&&current.level!=='trusted');
  }
  async function inspect(url) {
    current = (await send({type: 'analyze', url, linkText: currentLabel})).result; render(current); controls();
  }
  async function init() {
    settings = (await send({type: 'settings'})).settings;
    if(location.pathname.endsWith('/inspect.html')){
      $('context').textContent='LINK CHECK';
      await inspect(location.hash.slice(1));return;
    }
    const [tab] = await api.tabs.query({active: true, currentWindow: true});
    let url = tab?.url || '';
    if (url.startsWith(api.runtime.getURL('warning.html'))||url.startsWith(api.runtime.getURL('inspect.html'))) {
      const warning = new URL(url); currentLabel = warning.searchParams.get('label') || '';
      url = warning.hash.slice(1);
    }
    await inspect(url);
  }
  $('pause').addEventListener('click', async () => {
    try {settings = (await send({type: 'save', settings: {...settings, enabled: !settings.enabled}})).settings; controls(); message(settings.enabled ? 'Protection resumed.' : 'Protection paused, including your blocked list.');} catch(e) {message(e.message, true);}
  });
  $('protect').addEventListener('click',async()=>{
    if(!current?.hostname)return;
    try{
      const fresh=(await send({type:'settings'})).settings;
      const host=current.hostname.replace(/^www\./,'');
      const list=current.savedSite?(fresh.protected||[]).filter(d=>d!==current.savedSite):[...(fresh.protected||[]),host];
      settings=(await send({type:'save',settings:{...fresh,protected:list}})).settings;
      await inspect(current.url);
      message(current.savedSite?'Saved. Only save addresses you already know are correct. Similar-looking domains will be checked.':'Removed from your saved sites.');
    }catch(e){message(e.message,true);}
  });
  $('options').addEventListener('click', () => api.runtime.openOptionsPage());
  api.storage?.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(changes.settings)settings={...settings,...changes.settings.newValue};
    if(current&&(changes.settings||changes.feedSummary))inspect(current.url).catch(e=>message(e.message,true));
  });
  $('check-form').addEventListener('submit', async event => {
    event.preventDefault(); message('');
    try { currentLabel = ''; await inspect($('url').value); $('context').textContent = 'LINK INSPECTION'; } catch(e) {message(e.message, true);}
  });
  for (const action of ['trust', 'block']) $(action).addEventListener('click', async () => {
    if (!current?.hostname) return;
    const host = current.hostname;
    const key = action === 'trust' ? 'trusted' : 'blocked';
    try {
      const fresh = (await send({type: 'settings'})).settings;
      settings = (await send({type: 'save', settings: {...fresh, [key]: [...fresh[key], host]}})).settings;
      await inspect(current.url); message(host + ' and its subdomains ' + (action === 'trust' ? 'trusted.' : 'blocked on future top-level navigations.'));
    } catch(e) {message(e.message, true);}
  });
  init().catch(e => message(e.message, true));
})();
