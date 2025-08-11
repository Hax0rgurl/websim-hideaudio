export function initTabs() {
  const tabs = [
    {tab: document.getElementById('tab-encode'), panel: document.getElementById('panel-encode'), key: 'encode'},
    {tab: document.getElementById('tab-decode'), panel: document.getElementById('panel-decode'), key: 'decode'},
  ];
  function activate(targetKey) {
    tabs.forEach(({tab, panel, key}) => {
      const active = key === targetKey;
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      panel.classList.toggle('active', active);
    });
    localStorage.setItem('astg-tab', targetKey);
  }
  tabs.forEach(({tab, key}) => {
    tab.addEventListener('click', () => activate(key));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const idx = tabs.findIndex(t => t.key === key);
        const next = e.key === 'ArrowRight' ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
        tabs[next].tab.focus();
        activate(tabs[next].key);
      }
    });
  });
  const pref = localStorage.getItem('astg-tab');
  activate(pref === 'decode' ? 'decode' : 'encode');
}