import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Laptop,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  XCircle
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { formatDateTime, timeAgo } from '../lib/utils';
import type { ActiveSession, LoginEventRow } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../contexts/ToastContext';

const EVENT_LABELS: Record<string, string> = {
  login: 'Login',
  failed_login: 'Failed login',
  logout: 'Logout',
  password_change: 'Password changed',
  password_reset: 'Password reset',
  email_change: 'Email changed',
  session_revoked: 'Session revoked',
  session_revoked_all: 'All sessions revoked',
  unauthorized_signup: 'Blocked signup',
  invite_created: 'Invite created',
  invite_accepted: 'Invite accepted',
  invite_revoked: 'Invite revoked'
};

function isPhone(ua: string | null): boolean {
  return Boolean(ua && /iPhone|Android|Mobile/i.test(ua));
}

export default function SecurityPage() {
  const { isSuperuser } = useAuth();
  const { toast } = useToast();
  const [events, setEvents] = useState<LoginEventRow[]>([]);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revokeOne, setRevokeOne] = useState<ActiveSession | null>(null);
  const [revokeAll, setRevokeAll] = useState<ActiveSession | null>(null);

  const load = useCallback(async () => {
    if (!isSuperuser) {
      setLoading(false);
      return;
    }
    const [eventsRes, sessionsRes] = await Promise.all([
      supabase.from('login_events').select('*').order('created_at', { ascending: false }).limit(120),
      supabase.rpc('admin_list_sessions')
    ]);
    setEvents((eventsRes.data as LoginEventRow[] | null) ?? []);
    setSessions((sessionsRes.data as ActiveSession[] | null) ?? []);
    setLoading(false);
  }, [isSuperuser]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(id);
  }, [load]);

  if (!isSuperuser) {
    return (
      <div>
        <PageHeader title="Security" backTo="/settings" />
        <Card className="text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-rose-400" />
          <h2 className="mt-3 font-serif text-2xl font-semibold text-charcoal">Superuser only</h2>
          <p className="mt-1 text-sm text-charcoal-muted">
            Security activity and session management are available only to the application owner.
          </p>
        </Card>
      </div>
    );
  }

  const confirmRevokeOne = async () => {
    if (!revokeOne) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_revoke_session', { p_session_id: revokeOne.id });
      if (error) throw new Error(error.message);
      toast(data ? 'Session revoked' : 'Session marked revoked', 'success');
      setRevokeOne(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not revoke session.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmRevokeAll = async () => {
    if (!revokeAll) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('admin_revoke_all_sessions', { p_user_id: revokeAll.user_id });
      if (error) throw new Error(error.message);
      toast('All sessions revoked for that account', 'success');
      setRevokeAll(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not revoke sessions.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Security Activity"
        subtitle="Sessions, logins, and alerts"
        backTo="/settings"
        right={
          <Button size="sm" variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> <span className="hidden sm:inline">Refresh</span>
          </Button>
        }
      />

      <div className="mb-5 flex items-start gap-3 rounded-3xl border border-amber-200/70 bg-amber-50/60 p-4 text-sm text-amber-900/80">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p>
          Security alerts for new devices, password changes, and suspicious attempts are always sent to the superuser — both in-app
          and by email — and cannot be turned off by notification preferences.
        </p>
      </div>

      {loading ? (
        <PageSkeleton label="Reviewing security activity…" />
      ) : (
        <div className="space-y-7">
          <section>
            <h2 className="mb-3 flex items-center gap-2 font-serif text-2xl font-semibold text-charcoal">
              <Laptop className="h-5 w-5 text-rose-400" /> Active sessions
            </h2>
            {sessions.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-sand bg-white/40 px-4 py-4 text-center text-sm text-charcoal-muted">
                No active sessions found.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {sessions.map((s) => (
                  <li key={s.id} className="rounded-3xl border border-beige bg-white/85 p-4 shadow-card">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-beige text-charcoal-light">
                        {isPhone(s.user_agent) ? <Smartphone className="h-4 w-4" /> : <Laptop className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-charcoal">{s.display_name}</p>
                          <span className="rounded-full bg-beige px-2 py-0.5 text-[10px] uppercase tracking-wide text-charcoal-light">
                            {s.role}
                          </span>
                        </div>
                        <p className="truncate text-xs text-charcoal-muted">{s.email}</p>
                        <p className="mt-1 line-clamp-2 text-[11px] text-charcoal-muted">{s.user_agent || 'Unknown device'}</p>
                        <p className="mt-1 text-[11px] text-charcoal-muted">
                          Started {formatDateTime(s.created_at)} · Last active {timeAgo(s.updated_at)}
                        </p>
                        <p className="mt-0.5 break-all text-[10px] text-charcoal-muted/80">Session {s.id}</p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setRevokeOne(s)}>
                          <LogOut className="h-3.5 w-3.5" /> Revoke
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setRevokeAll(s)}>
                          Revoke all
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-3 flex items-center gap-2 font-serif text-2xl font-semibold text-charcoal">
              <ShieldAlert className="h-5 w-5 text-amber-500" /> Login & security events
            </h2>
            {events.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-sand bg-white/40 px-4 py-4 text-center text-sm text-charcoal-muted">
                No security events recorded yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {events.map((e) => {
                  const suspicious = e.event_type === 'failed_login' || e.event_type === 'unauthorized_signup' || e.is_new_device;
                  return (
                    <li
                      key={e.id}
                      className={`rounded-2xl border p-3.5 shadow-card ${
                        suspicious ? 'border-amber-200 bg-amber-50/50' : 'border-beige bg-white/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-charcoal">{EVENT_LABELS[e.event_type] || e.event_type}</span>
                            {e.is_new_device && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                                <AlertTriangle className="h-3 w-3" /> New device
                              </span>
                            )}
                            {e.event_type === 'login' && e.is_recognized && (
                              <span className="rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-medium text-sage-700">Recognized</span>
                            )}
                            {e.revoked_at && (
                              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-medium text-stone-600">Revoked</span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-charcoal-muted">
                            {e.email || 'Unknown account'}
                            {e.device_label ? ` · ${e.device_label}` : ''}
                            {e.browser ? ` · ${e.browser}` : ''}
                            {e.os ? ` · ${e.os}` : ''}
                          </p>
                          <p className="mt-0.5 text-[11px] text-charcoal-muted">
                            {formatDateTime(e.created_at)} · {timeAgo(e.created_at)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          {e.alert_sent_at ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-sage-700">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Alert emailed
                            </span>
                          ) : e.alert_error ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-rose-600" title={e.alert_error}>
                              <XCircle className="h-3.5 w-3.5" /> Email failed
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <p className="pb-2 text-center text-xs text-charcoal-muted">
            Need to manage who can access Tryst? Visit{' '}
            <Link to="/settings" className="text-rose-600 underline-offset-2 hover:underline">
              Settings → Partner access
            </Link>
            .
          </p>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(revokeOne)}
        title="Revoke this session?"
        message={`This will sign out ${revokeOne?.display_name || 'this device'} (${revokeOne?.email || ''}) immediately.`}
        confirmLabel="Revoke session"
        loading={busy}
        onCancel={() => setRevokeOne(null)}
        onConfirm={() => void confirmRevokeOne()}
      />

      <ConfirmDialog
        open={Boolean(revokeAll)}
        title="Revoke all sessions?"
        message={`This will sign out ${revokeAll?.display_name || 'this account'} on every device, including if they are currently using Tryst.`}
        confirmLabel="Revoke all"
        loading={busy}
        onCancel={() => setRevokeAll(null)}
        onConfirm={() => void confirmRevokeAll()}
      />
    </div>
  );
}
