import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sun, Moon, User, Menu, LogOut, Settings, ChevronDown } from 'lucide-react';
import { useThemeStore } from '../../store/themeStore';
import { useAuthStore } from '../../store/authStore';

export function Topbar({ title = 'Workspace', onMobileMenuClick }) {
  const { theme, toggleTheme } = useThemeStore();
  const { user, logout } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMobileMenuClick}
          aria-label="Open navigation menu"
          className="rounded-md p-1.5 text-content-secondary hover:bg-elevated hover:text-content-primary md:hidden focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-sm font-semibold text-content-primary sm:text-base">{title}</h1>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-elevated/60 text-content-secondary transition-colors duration-150 hover:text-content-primary focus:outline-none focus:ring-2 focus:ring-primary"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label="User menu"
            className="flex items-center gap-2 rounded-lg border border-border bg-elevated/60 px-2.5 py-1.5 text-sm text-content-secondary transition-colors duration-150 hover:text-content-primary focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <User className="h-4 w-4 text-primary" />
            <span className="hidden sm:inline text-xs font-medium text-content-primary">
              {user?.name || 'Account'}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-content-muted" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-52 rounded-panel border border-border bg-elevated p-1.5 shadow-xl z-50">
              <div className="border-b border-border px-3 py-2 mb-1">
                <p className="text-xs font-semibold text-content-primary truncate">{user?.name}</p>
                <p className="text-[11px] text-content-muted truncate">{user?.email}</p>
              </div>
              <Link
                to="/profile"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-content-secondary hover:bg-surface hover:text-content-primary"
              >
                <Settings className="h-3.5 w-3.5" />
                Profile &amp; Settings
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-error hover:bg-error/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
