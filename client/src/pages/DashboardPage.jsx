import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Workflow,
  Power,
  PlayCircle,
  CheckCircle2,
  Clock,
  AlertCircle,
  ArrowRight,
  Plus,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToastStore } from '../store/toastStore';
import { Skeleton } from '../components/ui/Skeleton';

export function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const addToast = useToastStore((s) => s.addToast);

  useEffect(() => {
    api
      .get('/dashboard/stats')
      .then((res) => setData(res.data))
      .catch((err) =>
        addToast({ type: 'error', title: 'Dashboard load failed', message: getApiErrorMessage(err) })
      )
      .finally(() => setLoading(false));
  }, [addToast]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const stats = data?.stats || {};
  const dailyRuns = data?.dailyRuns || [];
  const recentFailures = data?.recentFailures || [];
  const maxRuns = Math.max(1, ...dailyRuns.map((d) => d.success + d.failed));

  const cards = [
    { label: 'Total Workflows', value: stats.totalWorkflows ?? 0, icon: Workflow, color: 'text-primary' },
    { label: 'Active Workflows', value: stats.activeWorkflows ?? 0, icon: Power, color: 'text-success' },
    { label: 'Runs Today', value: stats.runsToday ?? 0, icon: PlayCircle, color: 'text-info' },
    { label: 'Success Rate (7d)', value: `${stats.successRate ?? 100}%`, icon: CheckCircle2, color: 'text-accent' },
    { label: 'Avg Duration', value: `${stats.avgDurationMs ?? 0}ms`, icon: Clock, color: 'text-warning' },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-content-primary">Dashboard</h2>
          <p className="text-sm text-content-secondary">
            Workspace automation health, execution volume, and recent failures.
          </p>
        </div>
        <Link
          to="/workflows"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4" />
          New Workflow
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-panel border border-border bg-surface p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-content-muted">{c.label}</p>
                <Icon className={`h-4 w-4 ${c.color}`} />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold text-content-primary">
                {c.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 7-day Bar Chart */}
        <div className="lg:col-span-7 rounded-panel border border-border bg-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-content-primary">Last 7 Days Executions</h3>
            <div className="flex items-center gap-3 text-[11px] text-content-muted">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-success" /> Success
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-error" /> Failed
              </span>
            </div>
          </div>

          <div className="flex h-44 items-end gap-3 pt-4">
            {dailyRuns.map((day) => {
              const total = day.success + day.failed;
              const successPct = Math.round((day.success / maxRuns) * 100);
              const failedPct = Math.round((day.failed / maxRuns) * 100);

              return (
                <div key={day.date} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                  <div className="flex w-full max-w-[36px] flex-col justify-end rounded-t bg-elevated/60 h-32 overflow-hidden">
                    {day.failed > 0 && (
                      <div
                        style={{ height: `${failedPct}%` }}
                        className="w-full bg-error transition-all"
                        title={`${day.failed} failed`}
                      />
                    )}
                    {day.success > 0 && (
                      <div
                        style={{ height: `${successPct}%` }}
                        className="w-full bg-success transition-all"
                        title={`${day.success} success`}
                      />
                    )}
                    {total === 0 && <div className="h-1 w-full bg-border/50" />}
                  </div>
                  <span className="font-mono text-[10px] text-content-muted">
                    {day.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Failures */}
        <div className="lg:col-span-5 rounded-panel border border-border bg-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-content-primary">Recent Failures</h3>
            <Link to="/executions?status=failed" className="text-xs text-primary hover:underline">
              View all
            </Link>
          </div>

          {recentFailures.length === 0 ? (
            <div className="flex h-36 flex-col items-center justify-center text-center">
              <CheckCircle2 className="h-7 w-7 text-success mb-2" />
              <p className="text-xs font-medium text-content-primary">No recent failures</p>
              <p className="text-[11px] text-content-muted">All recent runs completed cleanly.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentFailures.map((fail) => (
                <Link
                  key={fail._id}
                  to={`/executions/${fail._id}`}
                  className="flex items-start justify-between gap-2 rounded-lg border border-border bg-elevated/40 p-3 hover:border-error/50"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-content-primary truncate">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-error" />
                      {fail.workflowId?.name || 'Workflow'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-content-muted">
                      {fail.error || 'Execution failed'}
                    </p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-content-muted mt-0.5" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
