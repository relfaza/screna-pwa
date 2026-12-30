const STORAGE_KEY = 'screna.web.theme';

export type WebThemeMode = 'light' | 'dark';

function detectInitialTheme(): WebThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Abaikan jika storage dibatasi
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyThemeToDom(mode: WebThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
}

let current = $state<WebThemeMode>(detectInitialTheme());

export const webTheme = {
  get mode(): WebThemeMode {
    return current;
  },
  get isDark(): boolean {
    return current === 'dark';
  },
  init(): void {
    applyThemeToDom(current);
  },
  set(mode: WebThemeMode): void {
    current = mode;
    applyThemeToDom(mode);
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Abaikan
    }
  },
  toggle(): void {
    this.set(current === 'dark' ? 'light' : 'dark');
  },
};
