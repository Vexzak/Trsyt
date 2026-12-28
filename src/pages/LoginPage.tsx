import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Lock, Mail, ShieldCheck, ArrowLeft } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { logAnonymousSecurityEvent } from '../lib/security';
import { friendlyError } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';
import { AuthLayout } from '../components/layout/AuthLayout';
import { HeartMark } from '../components/ui/HeartMark';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { FullPageLoader } from '../components/ui/Spinner';

export default function LoginPage() {
  const { session, loading } = useAuth();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);

  if (loading) return <FullPageLoader />;
  if (session) return <Navigate to="/" replace />;

  const submitLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCanResendConfirmation(false);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password
      });
      if (signInError) {
        if (signInError.message.toLowerCase().includes('invalid login credentials')) {
          void logAnonymousSecurityEvent('failed_login', email.trim().toLowerCase());
        }
        throw signInError;
      }
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('email not confirmed')) {
        setCanResendConfirmation(true);
        setError('Please verify your email before signing in.');
      } else {
        setError(friendlyError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const resendConfirmation = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: `${window.location.origin}/login` }
      });
      if (resendError) throw resendError;
      setNotice('A new verification link was sent. Open it on this device to finish signing in.');
      setCanResendConfirmation(false);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const submitForgot = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError('Enter the email you signed up with.');
      return;
    }
    setBusy(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/reset-password`
      });
      if (resetError) throw resetError;
      setNotice('If that email belongs to Tryst, a password reset link is on its way.');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout tagline={<>Essak <HeartMark className="h-5 w-5 text-rose-500" /> Ashnairah</>}>
        {!isSupabaseConfigured && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
            Supabase is not configured yet. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to your
            <code> .env</code> file, then restart the dev server.
          </div>
        )}


          {mode === 'login' ? (
            <form onSubmit={submitLogin} className="space-y-4">
              <div>
                <h1 className="font-serif text-2xl font-semibold text-charcoal">Welcome back</h1>
                <p className="mt-1 text-sm text-charcoal-muted">Your private little world is waiting.</p>
              </div>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-[42px] h-4 w-4 text-charcoal-muted" />
                <Input
                  label="Email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="pl-10"
                  required
                />
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-[42px] h-4 w-4 text-charcoal-muted" />
                <Input
                  label="Password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10"
                  required
                />
              </div>
              {error && <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
              {notice && <p className="rounded-2xl bg-sage-50 px-4 py-2.5 text-sm text-sage-700">{notice}</p>}
              {canResendConfirmation && (
                <button
                  type="button"
                  disabled={busy || !email.trim()}
                  onClick={() => void resendConfirmation()}
                  className="block w-full text-center text-sm font-semibold text-rose-600 underline-offset-2 hover:underline disabled:opacity-50"
                >
                  Resend verification email
                </button>
              )}
              <Button type="submit" loading={busy} className="w-full" size="lg">
                Sign in
              </Button>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError(null);
                  setNotice(null);
                }}
                className="block w-full text-center text-sm text-rose-600 hover:text-rose-700"
              >
                Forgot your password?
              </button>
            </form>
          ) : (
            <form onSubmit={submitForgot} className="space-y-4">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="inline-flex items-center gap-1 text-xs text-charcoal-muted hover:text-charcoal"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </button>
              <div>
                <h1 className="font-serif text-2xl font-semibold text-charcoal">Reset password</h1>
                <p className="mt-1 text-sm text-charcoal-muted">We'll email you a secure link to choose a new password.</p>
              </div>
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
              {error && <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
              {notice && <p className="rounded-2xl bg-sage-50 px-4 py-2.5 text-sm text-sage-700">{notice}</p>}
              <Button type="submit" loading={busy} className="w-full" size="lg">
                Send reset link
              </Button>
            </form>
          )}
        <div className="mt-6 flex items-start justify-center gap-2 text-center text-xs text-charcoal-muted">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            Tryst is a private, invitation-only space for two. There is no public sign-up.{' '}
            <Link to="/accept-invite" className="text-rose-600 underline-offset-2 hover:underline">
              Have an invite?
            </Link>
          </p>
        </div>
    </AuthLayout>
  );
}
