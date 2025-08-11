export function initTheme() {
  const toggle = document.getElementById('darkModeToggle');
  const applyStored = () => {
    const pref = localStorage.getItem('astg-theme');
    if (pref === 'dark') document.body.classList.add('dark-mode');
  };
  applyStored();

  toggle.addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
    localStorage.setItem('astg-theme', document.body.classList.contains('dark-mode') ? 'dark' : 'light');
  });
}

