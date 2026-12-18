import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useToastStore } from '../../store/toastStore';

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const STYLES = {
  success: 'border-success/40 bg-surface text-content-primary',
  error: 'border-error/40 bg-surface text-content-primary',
  warning: 'border-warning/40 bg-surface text-content-primary',
  info: 'border-info/40 bg-surface text-content-primary',
};

const ICON_COLORS = {
  success: 'text-success',
  error: 'text-error',
  warning: 'text-warning',
  info: 'text-info',
};

export function ToastContainer() {
  const { toasts, removeToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]"
    >
      {toasts.map((toast) => {
        const Icon = ICONS[toast.type] || Info;
        return (
          <div
            key={toast.id}
            role="alert"
            className={`flex items-start gap-3 rounded-card border p-3.5 shadow-lg transition-all duration-150 ${STYLES[toast.type] || STYLES.info}`}
          >
            <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${ICON_COLORS[toast.type] || ICON_COLORS.info}`} />
            <div className="flex-1 min-w-0">
              {toast.title && (
                <p className="text-sm font-medium text-content-primary">{toast.title}</p>
              )}
              {toast.message && (
                <p className="text-xs text-content-secondary mt-0.5 break-words">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-content-muted hover:text-content-primary rounded p-0.5 focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
