import { useState } from 'react';
import { Shield, MailCheck, MailWarning, Save, KeyRound, Loader2 } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import api, { getApiErrorMessage } from '../services/api';

export function ProfilePage() {
  const { user, updateProfile, fetchMe } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const [name, setName] = useState(user?.name || '');
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [resending, setResending] = useState(false);

  async function handleSaveName(e) {
    e.preventDefault();
    setSavingName(true);
    try {
      await updateProfile({ name });
      addToast({ type: 'success', title: 'Profile updated', message: 'Your display name has been saved.' });
    } catch (err) {
      addToast({ type: 'error', title: 'Update failed', message: getApiErrorMessage(err) });
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await updateProfile({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      addToast({ type: 'success', title: 'Password changed', message: 'Your password has been updated.' });
    } catch (err) {
      addToast({ type: 'error', title: 'Password change failed', message: getApiErrorMessage(err) });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleResendVerification() {
    setResending(true);
    try {
      const res = await api.post('/auth/resend-verification');
      addToast({
        type: 'info',
        title: 'Verification sent',
        message: res.data.devVerificationToken
          ? `Dev token logged to server console: ${res.data.devVerificationToken.slice(0, 12)}...`
          : 'Check your inbox for the verification link.',
      });
      await fetchMe();
    } catch (err) {
      addToast({ type: 'error', title: 'Failed to send', message: getApiErrorMessage(err) });
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Account Summary */}
      <div className="rounded-panel border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-content-primary">{user?.name}</h2>
            <p className="text-sm text-content-secondary">{user?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-elevated px-2.5 py-1 text-xs font-medium capitalize text-content-primary">
              <Shield className="h-3.5 w-3.5 text-primary" />
              {user?.role || 'user'}
            </span>
            {user?.emailVerified ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-success/40 bg-success/10 px-2.5 py-1 text-xs font-medium text-success">
                <MailCheck className="h-3.5 w-3.5" />
                Verified
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning hover:bg-warning/20"
              >
                <MailWarning className="h-3.5 w-3.5" />
                {resending ? 'Sending...' : 'Verify Email'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-content-muted">Runs Today</p>
            <p className="mt-0.5 font-mono text-base font-semibold">{user?.usage?.runsToday ?? 0}</p>
          </div>
          <div>
            <p className="text-xs text-content-muted">AI Calls Today</p>
            <p className="mt-0.5 font-mono text-base font-semibold">{user?.usage?.aiCallsToday ?? 0}</p>
          </div>
          <div>
            <p className="text-xs text-content-muted">Total Runs</p>
            <p className="mt-0.5 font-mono text-base font-semibold">{user?.usage?.totalRuns ?? 0}</p>
          </div>
          <div>
            <p className="text-xs text-content-muted">Total AI Calls</p>
            <p className="mt-0.5 font-mono text-base font-semibold">{user?.usage?.totalAiCalls ?? 0}</p>
          </div>
        </div>
      </div>

      {/* Update Name */}
      <form onSubmit={handleSaveName} className="rounded-panel border border-border bg-surface p-6 space-y-4">
        <h3 className="text-base font-semibold text-content-primary">Profile Details</h3>
        <div>
          <label htmlFor="profile-name" className="block text-xs font-medium text-content-secondary mb-1.5">
            Display name
          </label>
          <input
            id="profile-name"
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full max-w-md rounded-lg border border-border bg-elevated px-3.5 py-2 text-sm text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <button
          type="submit"
          disabled={savingName}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-60"
        >
          {savingName ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save changes
        </button>
      </form>

      {/* Change Password */}
      <form onSubmit={handleChangePassword} className="rounded-panel border border-border bg-surface p-6 space-y-4">
        <h3 className="text-base font-semibold text-content-primary">Change Password</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="current-pw" className="block text-xs font-medium text-content-secondary mb-1.5">
              Current password
            </label>
            <input
              id="current-pw"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-border bg-elevated px-3.5 py-2 text-sm text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="block text-xs font-medium text-content-secondary mb-1.5">
              New password (min 8 chars)
            </label>
            <input
              id="new-pw"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-border bg-elevated px-3.5 py-2 text-sm text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingPassword}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-elevated px-4 py-2 text-xs font-medium text-content-primary hover:bg-primary hover:text-white transition-colors disabled:opacity-60"
        >
          {savingPassword ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <KeyRound className="h-3.5 w-3.5" />
          )}
          Update password
        </button>
      </form>
    </div>
  );
}
