import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Workflow,
  PlayCircle,
  Server,
  Ban,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToastStore } from '../store/toastStore';
import { Skeleton } from '../components/ui/Skeleton';

export function AdminPage() {
  const [tab, setTab] = useState('metrics');
  const [metrics, setMetrics] = useState(null);
  const [users, setUsers] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [executions, setExecutions] = useState([]);
  const [loading, setLoading] = useState(true);
  const addToast = useToastStore((s) => s.addToast);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, uRes, wRes, eRes] = await Promise.all([
        api.get('/admin/metrics'),
        api.get('/admin/users'),
        api.get('/admin/workflows'),
        api.get('/admin/executions'),
      ]);
      setMetrics(mRes.data.metrics);
      setUsers(uRes.data.items || []);
      setWorkflows(wRes.data.items || []);
      setExecutions(eRes.data.items || []);
    } catch (err) {
      addToast({ type: 'error', title: 'Admin load failed', message: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function toggleUser(user) {
    try {
      const res = await api.patch(`/admin/users/${user._id}/active`, { isActive: !user.isActive });
      setUsers((prev) =>
        prev.map((u) => (u._id === user._id ? { ...u, isActive: res.data.user.isActive } : u))
      );
      addToast({
        type: 'success',
        title: res.data.user.isActive ? 'User enabled' : 'User disabled',
        message: user.email,
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Action failed', message: getApiErrorMessage(err) });
    }
  }

  async function disableWorkflow(wf) {
    try {
      await api.patch(`/admin/workflows/${wf._id}/disable`);
      setWorkflows((prev) => prev.map((w) => (w._id === wf._id ? { ...w, isActive: false } : w)));
      addToast({ type: 'info', title: 'Workflow disabled', message: wf.name });
    } catch (err) {
      addToast({ type: 'error', title: 'Action failed', message: getApiErrorMessage(err) });
    }
  }

  const tabs = [
    { id: 'metrics', label: 'System Metrics', icon: Server },
    { id: 'users', label: `Users (${users.length})`, icon: Users },
    { id: 'workflows', label: `Workflows (${workflows.length})`, icon: Workflow },
    { id: 'executions', label: `Executions (${executions.length})`, icon: PlayCircle },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-content-primary">Admin Console</h2>
        <p className="text-sm text-content-secondary">
          Platform-wide metrics, user management, workflow controls, and execution audit.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                tab === t.id
                  ? 'bg-primary text-white'
                  : 'bg-surface border border-border text-content-secondary hover:text-content-primary'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : tab === 'metrics' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total Users', value: metrics?.totalUsers ?? 0 },
            { label: 'Active Users', value: metrics?.activeUsers ?? 0 },
            { label: 'Total Workflows', value: metrics?.totalWorkflows ?? 0 },
            { label: 'Active Workflows', value: metrics?.activeWorkflows ?? 0 },
            { label: 'Total Executions', value: metrics?.totalExecutions ?? 0 },
            { label: 'Failed Executions', value: metrics?.failedExecutions ?? 0 },
            { label: 'Server Uptime', value: `${metrics?.uptimeSeconds ?? 0}s` },
            { label: 'Memory RSS', value: `${metrics?.memoryRssMb ?? 0} MB` },
          ].map((item) => (
            <div key={item.label} className="rounded-panel border border-border bg-surface p-4">
              <p className="text-xs text-content-muted">{item.label}</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-content-primary">
                {item.value}
              </p>
            </div>
          ))}
        </div>
      ) : tab === 'users' ? (
        <div className="overflow-x-auto rounded-panel border border-border bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-elevated/50 text-content-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Runs Today</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-elevated/30">
                  <td className="px-4 py-3 font-medium text-content-primary">{u.name}</td>
                  <td className="px-4 py-3 text-content-secondary">{u.email}</td>
                  <td className="px-4 py-3 capitalize">{u.role}</td>
                  <td className="px-4 py-3 font-mono">{u.usage?.runsToday ?? 0}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        u.isActive ? 'bg-success/15 text-success' : 'bg-error/15 text-error'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleUser(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-elevated px-2.5 py-1 text-[11px] hover:border-primary"
                    >
                      {u.isActive ? <Ban className="h-3 w-3 text-error" /> : <CheckCircle2 className="h-3 w-3 text-success" />}
                      {u.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'workflows' ? (
        <div className="overflow-x-auto rounded-panel border border-border bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-elevated/50 text-content-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Workflow</th>
                <th className="px-4 py-3 font-medium">Owner</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Active</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {workflows.map((w) => (
                <tr key={w._id} className="hover:bg-elevated/30">
                  <td className="px-4 py-3 font-medium text-content-primary">{w.name}</td>
                  <td className="px-4 py-3 text-content-secondary">{w.ownerId?.email || '—'}</td>
                  <td className="px-4 py-3 capitalize">{w.status}</td>
                  <td className="px-4 py-3">{w.isActive ? 'Yes' : 'No'}</td>
                  <td className="px-4 py-3 text-right">
                    {w.isActive && (
                      <button
                        type="button"
                        onClick={() => disableWorkflow(w)}
                        className="inline-flex items-center gap-1 rounded-lg border border-error/40 bg-error/10 px-2.5 py-1 text-[11px] text-error"
                      >
                        <Ban className="h-3 w-3" /> Disable
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-panel border border-border bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-elevated/50 text-content-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Workflow</th>
                <th className="px-4 py-3 font-medium">Owner</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Trigger</th>
                <th className="px-4 py-3 text-right font-medium">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {executions.map((e) => (
                <tr key={e._id} className="hover:bg-elevated/30">
                  <td className="px-4 py-3 font-medium text-content-primary">
                    {e.workflowId?.name || 'Deleted'}
                  </td>
                  <td className="px-4 py-3 text-content-secondary">{e.ownerId?.email || '—'}</td>
                  <td className="px-4 py-3 capitalize">{e.status}</td>
                  <td className="px-4 py-3 capitalize">{e.triggeredBy}</td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/executions/${e._id}`}
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      View <ExternalLink className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
