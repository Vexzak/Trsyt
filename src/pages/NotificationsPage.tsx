import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  CalendarHeart,
  CheckCheck,
  Heart,
  MapPin,
  MessageCircleHeart,
  ShieldAlert,
  Sparkles,
  Camera
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { cn, timeAgo } from '../lib/utils';
import type { NotificationRow, NotificationType } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';

const TYPE_ICON: Record<NotificationType, typeof Bell> = {
  date_created: CalendarHeart,
  date_rescheduled: CalendarHeart,
  date_cancelled: CalendarHeart,
  date_reminder: BellRing,
  location_added: MapPin,
  dream_added: Sparkles,
  photos_added: Camera,
  note_added: MessageCircleHeart,
  security: ShieldAlert,
  system: Heart
};

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { coupleId, user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'all' | 'unread'>('all');

  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100);
    setNotifications((data as NotificationRow[] | null) ?? []);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtime('notifications', coupleId, load, Boolean(user && coupleId));

  const unread = useMemo(() => notifications.filter((n) => !n.read_at).length, [notifications]);
  const visible = useMemo(
    () => (tab === 'unread' ? notifications.filter((n) => !n.read_at) : notifications),
    [notifications, tab]
  );

  const markRead = async (n: NotificationRow) => {
    if (n.read_at) return;
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id);
    void load();
  };

  const markAllRead = async () => {
    if (!user) return;
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .is('read_at', null);
    void load();
  };

  const openNotification = async (n: NotificationRow) => {
    await markRead(n);
    if (n.link) navigate(n.link);
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Notifications"
        subtitle={unread > 0 ? `${unread} unread` : 'You are all caught up'}
        backTo="/"
        right={
          unread > 0 ? (
            <Button size="sm" variant="outline" onClick={() => void markAllRead()}>
              <CheckCheck className="h-4 w-4" /> <span className="hidden sm:inline">Mark all read</span>
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 inline-flex rounded-full border border-beige bg-white/80 p-1 shadow-card">
        {(['all', 'unread'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'rounded-full px-5 py-2 text-sm font-medium capitalize transition',
              tab === t ? 'bg-rose-500 text-white' : 'text-charcoal-light hover:bg-cream'
            )}
          >
            {t} {t === 'unread' && unread > 0 ? `(${unread})` : ''}
          </button>
        ))}
      </div>

      {loading ? (
        <PageSkeleton label="Loading notifications…" />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description="New dates, pinned places, photos, notes, and reminders will appear here."
        />
      ) : (
        <ul className="space-y-2">
          {visible.map((n) => {
            const Icon = TYPE_ICON[n.type] ?? Bell;
            const isSecurity = n.type === 'security';
            const isUnread = !n.read_at;
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => void openNotification(n)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-3xl border p-4 text-left shadow-card transition hover:shadow-lift',
                    isUnread ? 'border-rose-200 bg-white' : 'border-beige bg-white/65',
                    isSecurity && 'border-amber-200 bg-amber-50/50'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                      isSecurity ? 'bg-amber-100 text-amber-700' : 'bg-rose-50 text-rose-500'
                    )}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className={cn('text-sm text-charcoal', isUnread ? 'font-semibold' : 'font-medium')}>{n.title}</span>
                      {isUnread && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-500" />}
                    </span>
                    {n.body && <span className="mt-0.5 block text-sm leading-relaxed text-charcoal-light">{n.body}</span>}
                    <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-charcoal-muted">
                      <span>{timeAgo(n.created_at)}</span>
                      {n.email_error && <span className="text-rose-500">Email failed</span>}
                      {n.push_error && n.push_error !== 'No push subscriptions' && <span className="text-rose-500">Push failed</span>}
                      {isSecurity && <span className="text-amber-700">Security alert · always on</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
