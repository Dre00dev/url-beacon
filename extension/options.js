(() => {
  const {$, send, message} = UI;
  function fromForm() {return {enabled: $('enabled').checked, warnHigh: $('warnHigh').checked, inspectLinks: $('inspectLinks').checked, autoFeed:$('autoFeed').checked, protected:Sentinel.parseList($('protected').value), blocked: Sentinel.parseList($('blocked').value), trusted: Sentinel.parseList($('trusted').value)};}
  async function init() {
    const {settings} = await send({type: 'settings'});
    for (const key of ['enabled', 'warnHigh', 'inspectLinks','autoFeed']) $(key).checked = settings[key];
    for (const key of ['blocked', 'trusted','protected']) $(key).value = (settings[key]||[]).join('\n');
  }
  $('settings-form').addEventListener('submit', async event => {
    event.preventDefault(); $('save').disabled = true;
    try {await send({type: 'save', settings: fromForm()}); message('Saved. New navigations now use these settings.');} catch(e) {message(e.message, true);} finally {$('save').disabled = false;}
  });
  $('import-list').addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    try {
      if (file.size > 300000) throw new Error('Choose a plain-text file under 300 KB.');
      const domains = Sentinel.parseList($('blocked').value + '\n' + await file.text());
      $('blocked').value = domains.join('\n'); message('Loaded ' + domains.length + ' blocked domains. Review and save to apply.');
    } catch(e) {message(e.message, true);} finally {event.target.value = '';}
  });
  $('export').addEventListener('click', () => {
    try {
      const s = fromForm();
      const blob = new Blob([JSON.stringify({version: 1, settings: s}, null, 2)], {type: 'application/json'});
      const url = URL.createObjectURL(blob), anchor = document.createElement('a');
      anchor.href = url; anchor.download = 'url-beacon-settings.json'; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); message('Exported the settings currently shown.');
    } catch(e) {message(e.message, true);}
  });
  $('restore').addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    try {
      if (file.size > 600000) throw new Error('Choose a settings file under 600 KB.');
      const payload = JSON.parse(await file.text());
      if (payload.version !== 1) throw new Error('Unsupported settings file version.');
      const s = Sentinel.validateSettings(payload.settings);
      for (const key of ['enabled', 'warnHigh', 'inspectLinks','autoFeed']) $(key).checked = s[key];
      for (const key of ['blocked', 'trusted','protected']) $(key).value = s[key].join('\n');
      message('Settings restored to the form. Review and save to apply.');
    } catch(e) {message(e.message, true);} finally {event.target.value = '';}
  });
  init().catch(e => message(e.message, true));
})();
