import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, Loader2 } from 'lucide-react';
import { AuthLayout } from '../../components/auth/AuthLayout';
import api, { getApiErrorMessage } from '../../services/api';
import { useToastStore } from '../../store/toastStore';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const addToast = useToastStore((s) => s.addToast);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      addToast({ type: 'success', title: 'Password updated', message: 'You can now sign in.' });
      navigate('/login', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to reset password'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Set a new password" subtitle="Enter your reset token and new password">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-error/40 bg-error/10 px-3.5 py-2.5 text-xs text-error">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="token" className="block text-xs font-medium text-content-secondary mb-1.5">
            Reset token
          </label>
          <input
            id="token"
            type="text"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full rounded-lg border border-border bg-elevated px-3.5 py-2 font-mono text-xs text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-medium text-content-secondary mb-1.5">
            New password (min 8 characters)
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-lg border border-border bg-elevated px-3.5 py-2 text-sm text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-primary"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          Reset password
        </button>

        <p className="text-center text-xs text-content-secondary pt-2">
          <Link to="/login" className="font-medium text-primary hover:text-primary-hover">
            Return to sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
