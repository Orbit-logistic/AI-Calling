'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type PropsWithChildren,
} from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: string) => void;
}

const THEME_STORAGE_KEY = 'theme';
const ThemeContext = createContext<ThemeContextValue | null>(null);
const themeListeners = new Set<() => void>();
let currentTheme: Theme = 'light';

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.style.colorScheme = theme;
}

function getThemeSnapshot(): Theme {
  try {
    currentTheme = localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch (error) {
    console.error('[ThemeProvider] Could not load theme preference', error);
  }
  return currentTheme;
}

function getServerThemeSnapshot(): Theme {
  return 'light';
}

function subscribeToTheme(listener: () => void) {
  themeListeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    getThemeSnapshot();
    themeListeners.forEach((notify) => notify());
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    themeListeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  const setTheme = useCallback((nextTheme: string) => {
    const resolvedTheme: Theme = nextTheme === 'dark' ? 'dark' : 'light';
    currentTheme = resolvedTheme;
    applyTheme(resolvedTheme);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, resolvedTheme);
    } catch (error) {
      console.error('[ThemeProvider] Could not save theme preference', error);
    }

    themeListeners.forEach((notify) => notify());
  }, []);

  useEffect(() => applyTheme(theme), [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider.');
  return context;
}
