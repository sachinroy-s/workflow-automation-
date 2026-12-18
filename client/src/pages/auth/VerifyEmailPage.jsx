import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { AuthLayout } from '../../components/auth/AuthLayout';
import api, { getApiErrorMessage } from '../../services/api';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState(token ? 'verifying' : 'error');
  const [message, setMessage] = useState(token ? 'Verifying your email...' : 'Missing verification token');

  useEffect(() => {
    if (!token) return;
    api
      .post('/auth/verify-email', { token })
      .then((res) => {
        setStatus('success');
        setMessage(res.data.message || 'Email verified successfully');
      })
      .catch((err) => {
        setStatus('error');
        setMessage(getApiErrorMessage(err, 'Verification failed'));
      });
  }, [token]);

  return (
    <AuthLayout title="Email verification" subtitle="Confirming your FlowAI email address">
      <div className="flex flex-col items-center space-y-4 py-2 text-center">
        {status === 'verifying' && <Loader2 className="h-8 w-8 animate-spin text-primary" />}
        {status === 'success' && <CheckCircle2 className="h-8 w-8 text-success" />}
        {status === 'error' && <AlertCircle className="h-8 w-8 text-error" />}
        <p className="text-sm text-content-secondary">{message}</p>
        <Link
          to="/"
          className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover"
        >
          Go to Dashboard
        </Link>
      </div>
    </AuthLayout>
  );
}
