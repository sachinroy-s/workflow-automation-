import { Zap, Sun, Moon } from 'lucide-react';
import { useThemeStore } from '../../store/themeStore';
import { ToastContainer } from '../ui/Toast';

export function AuthLayout({ title, subtitle, children }) {
  const { theme, toggleTheme } = useThemeStore();

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-app px-4 py-10 text-content-primary">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-content-secondary hover:text-content-primary focus:outline-none focus:ring-2 focus:ring-primary"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-white shadow-md">
            <Zap className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-content-secondary">{subtitle}</p>}
        </div>

        <div className="rounded-panel border border-border bg-surface p-6 shadow-lg">
          {children}
        </div>
      </div>

      <ToastContainer />
    </div>
  );
}
