import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Copy,
  Download,
  Heart,
  LogOut,
  Mail,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import {
  disablePushNotifications,
  enablePushNotifications,
  hasActivePushSubscription,
  isIOS,
  isStandalone,
  pushSupported
} from '../lib/push';
import { formatDate, friendlyError } from '../lib/utils';
import type { Invite, NotificationPreferences, Profile } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Card, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Spinner } from '../components/ui/Spinner';

function Toggle({
  checked,
  onChange,
  disabled
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${
        checked ? 'bg-rose-500' : 'bg-sand'
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
          checked ? 'left-[22px]' : 'left-0.5'
        }`}
      />
    </button>
  );
}

function PrefRow({
  label,
  description,
  checked,
  onChange
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-charcoal">{label}</p>
        <p className="text-xs text-charcoal-muted">{description}</p>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}

export default function SettingsPage() {
  const { toast } = useToast();
  const { profile, partner, coupleId, user, isSuperuser, refresh, signOut, members } = useAuth();
  const { canPrompt, installed, promptInstall } = useInstallPrompt();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [savingName, setSavingName] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [prefsLoading, setPrefsLoading] = useState(true);
  const [pushActive, setPushActive] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [newInviteLink, setNewInviteLink] = useState<string | null>(null);
  const [removePartnerOpen, setRemovePartnerOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<Invite | null>(null);

  useEffect(() => {
    setDisplayName(profile?.display_name ?? '');
  }, [profile?.display_name]);

  const loadPrefs = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('notification_preferences').select('*').eq('user_id', user.id).maybeSingle();
    if (data) {
      setPrefs(data as NotificationPreferences);
    } else {
      const { data: created } = await supabase
        .from('notification_preferences')
        .insert({ user_id: user.id })
        .select('*')
        .maybeSingle();
      setPrefs((created as NotificationPreferences | null) ?? null);
    }
    setPrefsLoading(false);
  }, [user]);

  const loadInvites = useCallback(async () => {
    if (!isSuperuser || !coupleId) return;
    const { data } = await supabase
      .from('invites')
      .select('*')
      .eq('couple_id', coupleId)
      .order('created_at', { ascending: false });
    setInvites((data as Invite[] | null) ?? []);
  }, [isSuperuser, coupleId]);

  useEffect(() => {
    void loadPrefs();
    void loadInvites();
  }, [loadPrefs, loadInvites]);

  useEffect(() => {
    void hasActivePushSubscription().then(setPushActive);
  }, []);

  const saveName = async () => {
    if (!user || !displayName.trim()) return;
    setSavingName(true);
    const { error } = await supabase.from('profiles').update({ display_name: displayName.trim() }).eq('id', user.id);
    setSavingName(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    await refresh();
    toast('Name updated', 'success');
  };

  const updatePref = async (key: keyof NotificationPreferences, value: boolean) => {
    if (!user || !prefs) return;
    setPrefs({ ...prefs, [key]: value });
    const { error } = await supabase.from('notification_preferences').update({ [key]: value }).eq('user_id', user.id);
    if (error) {
      toast(error.message, 'error');
      void loadPrefs();
    }
  };

  const togglePush = async () => {
    if (!coupleId || !user) return;
    setPushBusy(true);
    try {
      if (pushActive) {
        const res = await disablePushNotifications();
        setPushActive(false);
        toast(res.message, 'success');
      } else {
        const res = await enablePushNotifications(coupleId, user.id);
        toast(res.message, res.ok ? 'success' : 'error');
        setPushActive(res.ok);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Push setup failed.', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const sendInvite = async () => {
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setNewInviteLink(null);
    try {
      const { data, error } = await supabase.rpc('admin_invite_partner', { p_email: inviteEmail.trim() });
      if (error) throw new Error(error.message);
      const invite = data as { token: string; email: string };
      const base = (import.meta.env.VITE_APP_URL as string | undefined) || window.location.origin;
      setNewInviteLink(`${base.replace(/\/$/, '')}/accept-invite?token=${invite.token}`);
      setInviteEmail('');
      toast('Invitation created', 'success');
      await loadInvites();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setInviting(false);
    }
  };

  const revokeInvite = async (id: string) => {
    const { error } = await supabase.rpc('admin_revoke_invite', { p_invite_id: id });
    if (error) toast(error.message, 'error');
    else toast('Invitation revoked', 'success');
    void loadInvites();
  };

  const removePartner = async () => {
    if (!partner) return;
    setRemoving(true);
    try {
      const { error } = await supabase.rpc('admin_remove_partner', { p_user_id: partner.id });
      if (error) throw new Error(error.message);
      toast('Partner access removed', 'success');
      setRemovePartnerOpen(false);
      await refresh();
    } catch (err) {
      toast(friendlyError(err), 'error');
    } finally {
      setRemoving(false);
    }
  };

  const copyInvite = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Link copied', 'success');
    } catch {
      toast('Could not copy — long-press to copy the link.', 'error');
    }
  };

  const sendPasswordReset = async () => {
    if (!profile?.email) return;
    setResetBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(profile.email, {
      redirectTo: `${window.location.origin}/reset-password`
    });
    setResetBusy(false);
    if (error) toast(error.message, 'error');
    else toast('Password reset email sent', 'success');
  };

  if (!profile || !user) return <Spinner />;

  const pendingInvites = invites.filter((i) => i.status === 'pending' && new Date(i.expires_at).getTime() > Date.now());
  const pendingLink = (inv: Invite) =>
    `${((import.meta.env.VITE_APP_URL as string | undefined) || window.location.origin).replace(/\/$/, '')}/accept-invite?token=${inv.token}`;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Settings" subtitle="Our space, our rules" />

      {/* Profile */}
      <Card>
        <div className="flex items-center gap-3">
          <Avatar name={profile.display_name || profile.email} size="lg" />
          <div className="min-w-0">
            <p className="truncate font-serif text-2xl font-semibold text-charcoal">{profile.display_name}</p>
            <p className="truncate text-sm text-charcoal-muted">{profile.email}</p>
            <Badge className={isSuperuser ? 'mt-1 bg-amber-100 text-amber-800' : 'mt-1 bg-sage-100 text-sage-700'}>
              {isSuperuser ? 'Superuser' : 'Member'}
            </Badge>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Input label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
          </div>
          <Button onClick={() => void saveName()} loading={savingName} disabled={!displayName.trim() || displayName.trim() === profile.display_name}>
            Save name
          </Button>
        </div>
      </Card>

      {/* Notifications */}
      <Card>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-rose-400" /> Notifications
        </CardTitle>
        <p className="mt-1 text-sm text-charcoal-muted">Choose what reaches you by email and push. Security alerts are always on.</p>

        {prefsLoading || !prefs ? (
          <Spinner />
        ) : (
          <div className="mt-3 divide-y divide-beige/70">
            <PrefRow
              label="Email notifications"
              description="Receive Tryst emails at your account address"
              checked={prefs.email_enabled}
              onChange={(v) => void updatePref('email_enabled', v)}
            />
            <PrefRow
              label="Push notifications"
              description="Browser / PWA push on this device"
              checked={prefs.push_enabled}
              onChange={(v) => void updatePref('push_enabled', v)}
            />
            <PrefRow
              label="New dates & changes"
              description="New dates, reschedules, and cancellations"
              checked={prefs.new_dates}
              onChange={(v) => void updatePref('new_dates', v)}
            />
            <PrefRow
              label="New places & dreams"
              description="When a place or dream destination is added"
              checked={prefs.new_locations}
              onChange={(v) => void updatePref('new_locations', v)}
            />
            <PrefRow
              label="New photos"
              description="When photos are added to a place or date"
              checked={prefs.new_media}
              onChange={(v) => void updatePref('new_media', v)}
            />
            <PrefRow
              label="New notes"
              description="When your partner leaves a private note"
              checked={prefs.new_notes}
              onChange={(v) => void updatePref('new_notes', v)}
            />
            <PrefRow
              label="Upcoming date reminders"
              description="A reminder about 24 hours before a date"
              checked={prefs.reminders}
              onChange={(v) => void updatePref('reminders', v)}
            />
          </div>
        )}

        <div className="mt-4 rounded-2xl bg-beige/50 p-4">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-charcoal-light" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-charcoal">Push on this device</p>
              <p className="mt-0.5 text-xs leading-relaxed text-charcoal-muted">
                {pushActive
                  ? 'This device is subscribed to Tryst push notifications.'
                  : pushSupported()
                    ? 'Enable push to get date, photo, and reminder alerts on this device.'
                    : isIOS() && !isStandalone()
                      ? 'On iPhone (iOS 16.4+), add Tryst to your Home Screen first, then enable push from the installed app.'
                      : 'Push is not supported on this browser.'}
              </p>
              {pushSupported() && (
                <Button
                  size="sm"
                  variant={pushActive ? 'outline' : 'primary'}
                  className="mt-2.5"
                  loading={pushBusy}
                  onClick={() => void togglePush()}
                >
                  {pushActive ? 'Turn off push on this device' : 'Enable push on this device'}
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-200/70 bg-amber-50/60 p-3.5 text-xs leading-relaxed text-amber-900/80">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            Security alerts (new device logins, password changes, blocked sign-ups, repeated failed logins) are always sent to the
            superuser in-app and by email. They cannot be disabled by notification preferences.
          </p>
        </div>
      </Card>

      {/* Partner access (superuser) */}
      {isSuperuser && (
        <Card>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-rose-400" /> Partner access
          </CardTitle>
          <p className="mt-1 text-sm text-charcoal-muted">
            Tryst is invitation-only for exactly two people. Only approved emails can create an account.
          </p>

          <div className="mt-4 space-y-2">
            {members.map((m) => {
              const isMe = m.user_id === user.id;
              const memberProfile: Profile | undefined = isMe ? profile : partner ?? undefined;
              return (
                <div key={m.id} className="flex items-center gap-3 rounded-2xl border border-beige bg-white/70 p-3">
                  <Avatar name={memberProfile?.display_name || memberProfile?.email || '?'} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-charcoal">
                      {memberProfile?.display_name || 'Member'} {isMe && <span className="text-charcoal-muted">(you)</span>}
                    </p>
                    <p className="truncate text-xs text-charcoal-muted">{memberProfile?.email}</p>
                  </div>
                  <Badge className={m.member_role === 'owner' ? 'bg-amber-100 text-amber-800' : 'bg-sage-100 text-sage-700'}>
                    {m.member_role === 'owner' ? 'Superuser' : 'Partner'}
                  </Badge>
                </div>
              );
            })}
          </div>

          {!partner && (
            <div className="mt-4 rounded-2xl border border-beige bg-cream/60 p-4">
              <p className="flex items-center gap-2 text-sm font-medium text-charcoal">
                <UserPlus className="h-4 w-4 text-rose-400" /> Invite your partner
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <div className="flex-1">
                  <Input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="partner@example.com"
                  />
                </div>
                <Button onClick={() => void sendInvite()} loading={inviting} disabled={!inviteEmail.trim()}>
                  <Send className="h-4 w-4" /> Create invite
                </Button>
              </div>
              <p className="mt-2 text-xs text-charcoal-muted">
                Share the generated link with her. She'll set a password and verify her email. Invites expire in 7 days.
              </p>
            </div>
          )}

          {partner && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-cream/60 p-3.5">
              <p className="text-xs leading-relaxed text-charcoal-muted">
                Removing your partner revokes her sessions and deletes her account. Shared content stays with the couple.
              </p>
              <Button size="sm" variant="danger" onClick={() => setRemovePartnerOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </Button>
            </div>
          )}

          {newInviteLink && (
            <div className="mt-3 rounded-2xl border border-sage-200 bg-sage-50 p-3.5">
              <p className="text-xs font-medium text-sage-700">Invite link for {inviteEmail || 'your partner'}</p>
              <p className="mt-1 break-all text-xs text-charcoal-light">{newInviteLink}</p>
              <Button size="sm" variant="outline" className="mt-2" onClick={() => void copyInvite(newInviteLink)}>
                <Copy className="h-3.5 w-3.5" /> Copy link
              </Button>
            </div>
          )}

          {pendingInvites.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-sm font-medium text-charcoal-light">Pending invitations</p>
              <ul className="space-y-2">
                {pendingInvites.map((inv) => (
                  <li key={inv.id} className="rounded-2xl border border-beige bg-white/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-charcoal">{inv.email}</p>
                        <p className="text-[11px] text-charcoal-muted">Expires {formatDate(inv.expires_at, 'MMM d, yyyy h:mm a')}</p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => void copyInvite(pendingLink(inv))}>
                          <Copy className="h-3.5 w-3.5" /> Copy
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setPendingRevoke(inv)}>
                          Revoke
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {/* Install */}
      <Card>
        <CardTitle className="flex items-center gap-2">
          <Download className="h-5 w-5 text-rose-400" /> Install Tryst
        </CardTitle>
        <p className="mt-1 text-sm text-charcoal-muted">
          Tryst works as an app on your phone, tablet, and desktop. On iPhone, open in Safari → Share → Add to Home Screen. On
          Android/Chrome, use the browser menu → Install app.
        </p>
        {installed ? (
          <p className="mt-3 rounded-2xl bg-sage-50 px-4 py-2.5 text-sm text-sage-700">Tryst is installed on this device.</p>
        ) : canPrompt ? (
          <Button className="mt-3" onClick={() => void promptInstall()}>
            <Download className="h-4 w-4" /> Install app
          </Button>
        ) : (
          <p className="mt-3 rounded-2xl bg-beige/50 px-4 py-2.5 text-xs text-charcoal-muted">
            {isIOS()
              ? 'On iPhone: tap the Share button in Safari, then “Add to Home Screen”.'
              : 'Your browser will offer an install option in its menu when available.'}
          </p>
        )}
      </Card>

      {/* Account */}
      <Card>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-5 w-5 text-rose-400" /> Account & security
        </CardTitle>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {isSuperuser && (
            <Link to="/security">
              <Button variant="outline" className="w-full sm:w-auto">
                <ShieldCheck className="h-4 w-4" /> Security activity
              </Button>
            </Link>
          )}
          <Button variant="outline" onClick={() => void sendPasswordReset()} loading={resetBusy}>
            <Mail className="h-4 w-4" /> Send password reset email
          </Button>
          <Button variant="ghost" onClick={() => void signOut()}>
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>
        <p className="mt-3 text-xs text-charcoal-muted">
          Signed in as {profile.email}. Email changes are handled by the superuser through Supabase Auth and logged in security
          activity.
        </p>
      </Card>

      <div className="flex flex-col items-center gap-1 pb-2 pt-1 text-center text-xs text-charcoal-muted">
        <span className="inline-flex items-center gap-1.5 font-serif text-base text-charcoal-light">
          Tryst <Heart className="h-3 w-3 fill-rose-400 text-rose-400" />
        </span>
        <span>Two hearts. Countless places. One story.</span>
      </div>

      <ConfirmDialog
        open={Boolean(pendingRevoke)}
        title="Revoke this invitation?"
        message={`The link sent to ${pendingRevoke?.email ?? ''} will stop working.`}
        confirmLabel="Revoke invite"
        onCancel={() => setPendingRevoke(null)}
        onConfirm={() => {
          if (pendingRevoke) void revokeInvite(pendingRevoke.id);
          setPendingRevoke(null);
        }}
      />

      <ConfirmDialog
        open={removePartnerOpen}
        title="Remove partner access?"
        message="Your partner will be signed out of every device and her account will be removed. This cannot be undone."
        confirmLabel="Remove partner"
        loading={removing}
        onCancel={() => setRemovePartnerOpen(false)}
        onConfirm={() => void removePartner()}
      />
    </div>
  );
}
