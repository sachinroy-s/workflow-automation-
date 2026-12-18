import { useEffect, useState } from 'react';
import { Activity, Layers } from 'lucide-react';
import api from '../services/api';
import { useToastStore } from '../store/toastStore';
import { EmptyState } from '../components/ui/EmptyState';

export function PlaceholderPage({ name, description }) {
  const [health, setHealth] = useState(null);
  const addToast = useToastStore((s) => s.addToast);

  useEffect(() => {
    let mounted = true;
    api
      .get('/health')
      .then((res) => {
        if (mounted) setHealth(res.data);
      })
      .catch(() => {
        if (mounted) setHealth({ status: 'offline' });
      });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-border bg-surface p-5">
        <div>
          <h2 className="text-lg font-semibold text-content-primary">{name}</h2>
          <p className="mt-1 text-sm text-content-secondary">{description}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-lg border border-border bg-elevated px-3 py-1.5 text-xs font-mono text-content-secondary">
            <Activity className="h-3.5 w-3.5 text-accent" />
            API: {health ? health.status : 'checking...'}
          </span>
          <button
            type="button"
            onClick={() =>
              addToast({
                type: 'success',
                title: 'FlowAI Ready',
                message: 'Phase 0 design tokens and toast notifications are active.',
              })
            }
            className="rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary"
          >
            Test Toast
          </button>
        </div>
      </div>

      <EmptyState
        icon={Layers}
        title={`${name} module coming in upcoming phases`}
        description="The Phase 0 shell, routing, dark/light theme tokens, and API connectivity are initialized."
      />
    </div>
  );
}
