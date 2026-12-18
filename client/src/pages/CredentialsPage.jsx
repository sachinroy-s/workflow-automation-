import { useEffect, useState, useCallback } from 'react';
import {
  KeyRound,
  Plus,
  Lock,
  Trash2,
  Pencil,
  CheckCircle2,
  Loader2,
  X,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToastStore } from '../store/toastStore';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

const CREDENTIAL_FIELDS = {
  api_key: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  bearer_token: [{ key: 'token', label: 'Bearer Token', type: 'password' }],
  telegram: [{ key: 'botToken', label: 'Bot Token', type: 'password' }],
  discord: [{ key: 'webhookUrl', label: 'Webhook URL', type: 'text' }],
  smtp: [
    { key: 'host', label: 'SMTP Host', type: 'text' },
    { key: 'port', label: 'Port', type: 'number' },
    { key: 'user', label: 'Username', type: 'text' },
    { key: 'pass', label: 'Password', type: 'password' },
    { key: 'from', label: 'From Email', type: 'text' },
  ],
};

export function CredentialsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [name, setName] = useState('');
  const [type, setType] = useState('api_key');
  const [formData, setFormData] = useState({});
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState(null);

  const addToast = useToastStore((s) => s.addToast);

  const fetchCredentials = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/credentials');
      setItems(res.data.items || []);
    } catch (err) {
      addToast({ type: 'error', title: 'Load failed', message: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchCredentials();
  }, [fetchCredentials]);

  function openCreate() {
    setEditing(null);
    setName('');
    setType('api_key');
    setFormData({});
    setModalOpen(true);
  }

  function openEdit(cred) {
    setEditing(cred);
    setName(cred.name);
    setType(cred.type);
    setFormData({});
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        const payload = { name, type };
        if (Object.keys(formData).length > 0) {
          payload.data = formData;
        }
        await api.patch(`/credentials/${editing._id}`, payload);
        addToast({ type: 'success', title: 'Credential updated', message: name });
      } else {
        await api.post('/credentials', { name, type, data: formData });
        addToast({ type: 'success', title: 'Credential saved', message: 'Encrypted with AES-256-GCM' });
      }
      setModalOpen(false);
      fetchCredentials();
    } catch (err) {
      addToast({ type: 'error', title: 'Save failed', message: getApiErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function handleTest(cred) {
    setTestingId(cred._id);
    try {
      const res = await api.post(`/credentials/${cred._id}/test`);
      addToast({
        type: res.data.ok ? 'success' : 'warning',
        title: res.data.ok ? 'Credential valid' : 'Credential warning',
        message: res.data.message,
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Test failed', message: getApiErrorMessage(err) });
    } finally {
      setTestingId(null);
    }
  }

  async function handleDelete(cred) {
    try {
      await api.delete(`/credentials/${cred._id}`);
      addToast({ type: 'info', title: 'Credential deleted', message: cred.name });
      fetchCredentials();
    } catch (err) {
      addToast({ type: 'error', title: 'Delete failed', message: getApiErrorMessage(err) });
    }
  }

  const fields = CREDENTIAL_FIELDS[type] || [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-content-primary">Credentials</h2>
          <p className="text-sm text-content-secondary">
            Secrets are encrypted at rest with AES-256-GCM and never returned to the browser.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4" />
          New Credential
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No credentials yet"
          description="Add SMTP, Telegram, Discord, or API Key credentials to use in action nodes."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4" />
              Add Credential
            </button>
          }
        />
      ) : (
        <div className="divide-y divide-border rounded-panel border border-border bg-surface">
          {items.map((cred) => (
            <div
              key={cred._id}
              className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-elevated/40"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <Lock className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-content-primary">{cred.name}</p>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-content-muted">
                    <span className="rounded bg-elevated px-1.5 py-0.5 font-mono uppercase">
                      {cred.type}
                    </span>
                    <span className="font-mono">ID: {cred._id}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleTest(cred)}
                  disabled={testingId === cred._id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-content-primary hover:border-primary"
                >
                  {testingId === cred._id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                  )}
                  Test
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(cred)}
                  aria-label="Edit credential"
                  className="rounded-lg p-1.5 text-content-muted hover:bg-elevated hover:text-content-primary"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(cred)}
                  aria-label="Delete credential"
                  className="rounded-lg p-1.5 text-content-muted hover:bg-error/10 hover:text-error"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-panel border border-border bg-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-content-primary">
                {editing ? 'Edit Credential' : 'New Credential'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-content-muted hover:text-content-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-content-secondary mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Production Telegram Bot"
                  className="w-full rounded-lg border border-border bg-elevated px-3 py-2 text-xs text-content-primary focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-content-secondary mb-1">Type</label>
                <select
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value);
                    setFormData({});
                  }}
                  className="w-full rounded-lg border border-border bg-elevated px-3 py-2 text-xs text-content-primary focus:border-primary focus:outline-none"
                >
                  <option value="api_key">API Key</option>
                  <option value="bearer_token">Bearer Token</option>
                  <option value="smtp">SMTP Email</option>
                  <option value="telegram">Telegram Bot</option>
                  <option value="discord">Discord Webhook</option>
                </select>
              </div>

              {fields.map((f) => (
                <div key={f.key}>
                  <label className="block text-xs font-medium text-content-secondary mb-1">
                    {f.label}
                  </label>
                  <input
                    type={f.type}
                    required={!editing}
                    value={formData[f.key] ?? ''}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                    placeholder={editing ? 'Leave blank to keep existing secret' : ''}
                    className="w-full rounded-lg border border-border bg-elevated px-3 py-2 font-mono text-xs text-content-primary focus:border-primary focus:outline-none"
                  />
                </div>
              ))}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-border bg-elevated px-4 py-2 text-xs font-medium text-content-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Credential
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
