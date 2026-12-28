// Tryst — push-notification
// Delivers a Web Push notification for an existing in-app notification using
// VAPID keys. Respects push_enabled preferences for ordinary notifications.
import { handleOptions, json } from '../_shared/cors.ts';
import { adminClient, getAuthedUser, isCoupleMember } from '../_shared/supabase.ts';
import { sendPushToUser } from '../_shared/push.ts';

interface NotificationRow {
  id: string;
  couple_id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  push_sent_at: string | null;
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const user = await getAuthedUser(req);
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { notification_id } = await req.json();
    if (!notification_id) return json({ error: 'notification_id is required' }, 400);

    const admin = adminClient();
    const { data: notification } = await admin
      .from('notifications')
      .select('id, couple_id, user_id, type, title, body, link, push_sent_at')
      .eq('id', notification_id)
      .maybeSingle<NotificationRow>();

    if (!notification) return json({ error: 'Notification not found' }, 404);
    if (!(await isCoupleMember(admin, user.id, notification.couple_id))) {
      return json({ error: 'Forbidden' }, 403);
    }
    if (notification.push_sent_at) {
      return json({ skipped: true, reason: 'Push already sent' });
    }

    if (notification.type !== 'security') {
      const { data: prefs } = await admin
        .from('notification_preferences')
        .select('push_enabled')
        .eq('user_id', notification.user_id)
        .maybeSingle();
      if (prefs && prefs.push_enabled === false) {
        return json({ skipped: true, reason: 'Recipient disabled push notifications' });
      }
    }

    const result = await sendPushToUser(admin, notification.user_id, {
      title: notification.title,
      body: notification.body || 'Something new is waiting for you in Tryst.',
      url: notification.link || '/',
      tag: notification.id
    });

    if (result.sent > 0) {
      await admin
        .from('notifications')
        .update({ push_sent_at: new Date().toISOString(), push_error: null })
        .eq('id', notification.id);
      return json({ sent: result.sent, failed: result.failed });
    }

    await admin
      .from('notifications')
      .update({ push_error: result.error || 'Push delivery failed' })
      .eq('id', notification.id);
    return json({ sent: 0, failed: result.failed, error: result.error }, result.error === 'No push subscriptions' ? 200 : 502);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
