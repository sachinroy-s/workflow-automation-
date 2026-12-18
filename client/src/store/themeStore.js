import { create } from 'zustand';

const STORAGE_KEY = 'flowai-theme';

function applyThemeToDom(theme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
}

function getInitialTheme() {
  if (typeof window === 'undefined') return 'dark';
  const saved = localStorage.getItem(STORAGE_KEY);
  const initial = saved === 'light' ? 'light' : 'dark';
  applyThemeToDom(initial);
  return initial;
}

export const useThemeStore = create((set) => ({
  theme: getInitialTheme(),
  toggleTheme: () =>
    set((state) => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem(STORAGE_KEY, next);
      applyThemeToDom(next);
      return { theme: next };
    }),
  setTheme: (theme) => {
    const next = theme === 'light' ? 'light' : 'dark';
    localStorage.setItem(STORAGE_KEY, next);
    applyThemeToDom(next);
    set({ theme: next });
  },
}));
