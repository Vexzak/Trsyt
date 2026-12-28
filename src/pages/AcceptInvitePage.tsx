import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Heart, Mail, Lock, User } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { logAnonymousSecurityEvent } from '../lib/security';
import { friendlyError } from '../lib/utils';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';

interface InviteInfo {
  email: string;
  status: string;
  expires_at: string;
  couple_name: string;
}

export default function AcceptInvitePage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!token) {
        setInvalid('This invite link is missing its token.');
        setLoading(false);
        return;
      }
      const { data, error: rpcError } = await supabase.rpc('get_invite', { p_token: token });
      if (!active) return;
      const row = Array.isArray(data) ? (data[0] as InviteInfo | undefined) : (data as InviteInfo | null);
      if (rpcError || !row) {
        setInvalid('This invite link is not valid.');
      } else if (row.status !== 'pending') {
        setInvalid(row.status === 'accepted' ? 'This invite has already been used.' : 'This invite is no longer active.');
      } else if (new Date(row.expires_at).getTime() < Date.now()) {
        setInvalid('This invite has expired. Ask your partner to send a new one.');
      } else {
        setInvite(row);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [token]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { error: signUpError } = await supabase.auth.signUp({
        email: invite.email,
        password,
        options: {
          data: { app: 'tryst', display_name: name.trim() || invite.email.split('@')[0] },
          emailRedirectTo: `${window.location.origin}/login`
        }
      });
      if (signUpError) {
        if (signUpError.message.includes('TRYST_INVITE_ONLY') || signUpError.message.toLowerCase().includes('database error')) {
          void logAnonymousSecurityEvent('unauthorized_signup', invite.email);
        }
        throw signUpError;
      }
      setDone(true);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout tagline="A private invitation, just for you">
          {!isSupabaseConfigured ? (
            <p className="text-center text-sm text-charcoal-muted">Supabase is not configured yet.</p>
          ) : loading ? (
            <p className="text-center text-sm text-charcoal-muted">Checking your invitation…</p>
          ) : done ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-500">
                <Heart className="h-6 w-6" />
              </div>
              <h1 className="font-serif text-2xl font-semibold text-charcoal">You're almost in</h1>
              <p className="text-sm leading-relaxed text-charcoal-muted">
                We sent a verification link to <span className="font-medium text-charcoal">{invite?.email}</span>. Verify your
                email, then sign in to enter your shared world.
              </p>
              <Link to="/login">
                <Button className="w-full">Go to sign in</Button>
              </Link>
            </div>
          ) : invalid || !invite ? (
            <div className="space-y-4 text-center">
              <h1 className="font-serif text-2xl font-semibold text-charcoal">Invite unavailable</h1>
              <p className="text-sm leading-relaxed text-charcoal-muted">{invalid || 'This invitation could not be found.'}</p>
              <Link to="/login">
                <Button variant="outline" className="w-full">
                  Back to sign in
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <h1 className="font-serif text-2xl font-semibold text-charcoal">Welcome to Tryst</h1>
                <p className="mt-1 text-sm text-charcoal-muted">
                  You've been invited to join <span className="font-medium text-charcoal">{invite.couple_name}</span>.
                </p>
              </div>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-[42px] h-4 w-4 text-charcoal-muted" />
                <Input label="Email" value={invite.email} readOnly disabled className="pl-10" />
              </div>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-[42px] h-4 w-4 text-charcoal-muted" />
                <Input
                  label="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="What should your partner see?"
                  className="pl-10"
                  maxLength={60}
                />
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-[42px] h-4 w-4 text-charcoal-muted" />
                <Input
                  label="Create password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="pl-10"
                  required
                />
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-[42px] h-4 w-4 text-charcoal-muted" />
                <Input
                  label="Confirm password"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repeat your password"
                  className="pl-10"
                  required
                />
              </div>
              {error && <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
              <Button type="submit" loading={busy} className="w-full" size="lg">
                Accept invitation
              </Button>
            </form>
          )}
    </AuthLayout>
  );
}
