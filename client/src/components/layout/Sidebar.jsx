import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Workflow,
  PlayCircle,
  KeyRound,
  LayoutTemplate,
  ShieldCheck,
  Zap,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

import { useAuthStore } from '../../store/authStore';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/workflows', label: 'Workflows', icon: Workflow },
  { to: '/executions', label: 'Executions', icon: PlayCircle },
  { to: '/credentials', label: 'Credentials', icon: KeyRound },
  { to: '/templates', label: 'Templates', icon: LayoutTemplate },
  { to: '/admin', label: 'Admin', icon: ShieldCheck, adminOnly: true },
];

export function Sidebar({ collapsed, onToggle }) {
  const user = useAuthStore((s) => s.user);
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'admin');
  return (
    <aside
      className={`flex flex-col border-r border-border bg-surface transition-all duration-200 ${
        collapsed ? 'w-16' : 'w-60'
      }`}
    >
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-border px-3.5">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
            <Zap className="h-4 w-4" />
          </div>
          {!collapsed && (
            <span className="text-base font-semibold tracking-tight text-content-primary truncate">
              FlowAI
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="rounded-md p-1.5 text-content-secondary hover:bg-elevated hover:text-content-primary focus:outline-none focus:ring-2 focus:ring-primary"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Main navigation" className="flex-1 space-y-1 p-2.5">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-primary ${
                  isActive
                    ? 'bg-primary-soft text-primary'
                    : 'text-content-secondary hover:bg-elevated hover:text-content-primary'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer status */}
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-2 text-xs text-content-muted">
          <span className="h-2 w-2 rounded-full bg-success shrink-0" />
          {!collapsed && <span className="truncate">v1.0.0 • Phase 0</span>}
        </div>
      </div>
    </aside>
  );
}
