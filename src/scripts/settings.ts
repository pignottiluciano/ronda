// The header's settings menu: anchors it under the gear and holds the theme preference ('system' follows
// prefers-color-scheme; the others force it via data-theme). The same key is read before paint by the inline script in Base.astro.

const KEY = 'ronda.theme';
const THEMES = ['system', 'light', 'dark'] as const;
type Theme = (typeof THEMES)[number];

const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);

function readTheme(): Theme {
  try {
    const value = localStorage.getItem(KEY);
    return isTheme(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

function applyTheme(theme: Theme) {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Cosmetic preference: if storage is blocked it just won't persist.
  }
}

const gear = document.getElementById('settings-toggle') as HTMLButtonElement;
const menu = document.getElementById('settings-menu') as HTMLElement;

menu.querySelector<HTMLInputElement>(`input[name="theme"][value="${readTheme()}"]`)!.checked = true;

menu.addEventListener('change', (event) => {
  const { name, value } = event.target as HTMLInputElement;
  if (name === 'theme' && isTheme(value)) applyTheme(value);
});

// Popovers render in the top layer, so anchor the menu under the gear by hand. On a phone it is a sheet from the bottom (CSS).
menu.addEventListener('beforetoggle', (event) => {
  if ((event as ToggleEvent).newState !== 'open') return;
  const sheet = !matchMedia('(min-width: 40rem)').matches;
  const rect = gear.getBoundingClientRect();
  menu.style.top = sheet ? '' : `${rect.bottom + 8}px`;
  menu.style.right = sheet ? '' : `${document.documentElement.clientWidth - rect.right}px`;
});
menu.addEventListener('toggle', (event) => gear.setAttribute('aria-expanded', String((event as ToggleEvent).newState === 'open')));
