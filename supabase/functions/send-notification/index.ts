// Tryst — send-notification
// Sends a transactional email via Resend for an existing in-app notification.
// Respects each recipient's ordinary notification preferences. Security alerts
// are handled separately by security-alert and are always on.
import { handleOptions, json } from '../_shared/cors.ts';
import { adminClient, getAuthedUser, isCoupleMember } from '../_shared/supabase.ts';
import { notificationEmail, sendEmail } from '../_shared/email.ts';

interface NotificationRow {
  id: string;
  couple_id: string;
  user_id: string;
  actor_id: string | null;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  email_sent_at: string | null;
}

interface Prefs {
  email_enabled: boolean;
  new_dates: boolean;
  new_locations: boolean;
  new_media: boolean;
  new_notes: boolean;
  reminders: boolean;
}

function prefAllows(type: string, prefs: Prefs): boolean {
  if (!prefs.email_enabled) return false;
  switch (type) {
    case 'date_created':
    case 'date_rescheduled':
    case 'date_cancelled':
      return prefs.new_dates;
    case 'date_reminder':
      return prefs.reminders;
    case 'location_added':
    case 'dream_added':
      return prefs.new_locations;
    case 'photos_added':
      return prefs.new_media;
    case 'note_added':
      return prefs.new_notes;
    case 'system':
      return true;
    default:
      return false;
  }
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const user = await getAuthedUser(req);
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { notification_id } = await req.json();
    if (!notification_id || typeof notification_id !== 'string') {
      return json({ error: 'notification_id is required' }, 400);
    }

    const admin = adminClient();
    const { data: notification, error } = await admin
      .from('notifications')
      .select('id, couple_id, user_id, actor_id, type, title, body, link, email_sent_at')
      .eq('id', notification_id)
      .maybeSingle<NotificationRow>();

    if (error) return json({ error: error.message }, 500);
    if (!notification) return json({ error: 'Notification not found' }, 404);

    const member = await isCoupleMember(admin, user.id, notification.couple_id);
    if (!member) return json({ error: 'Forbidden' }, 403);

    if (notification.type === 'security') {
      return json({ skipped: true, reason: 'Security alerts use the always-on security-alert function' });
    }
    if (notification.email_sent_at) {
      return json({ skipped: true, reason: 'Already emailed' });
    }

    const { data: recipient } = await admin
      .from('profiles')
      .select('email, display_name')
      .eq('id', notification.user_id)
      .maybeSingle();

    if (!recipient?.email) return json({ error: 'Recipient not found' }, 404);

    const { data: prefs } = await admin
      .from('notification_preferences')
      .select('email_enabled, new_dates, new_locations, new_media, new_notes, reminders')
      .eq('user_id', notification.user_id)
      .maybeSingle<Prefs>();

    const effectivePrefs: Prefs = prefs ?? {
      email_enabled: true,
      new_dates: true,
      new_locations: true,
      new_media: true,
      new_notes: true,
      reminders: true
    };

    if (!prefAllows(notification.type, effectivePrefs)) {
      return json({ skipped: true, reason: 'Recipient disabled this email category' });
    }

    const email = notificationEmail({
      title: notification.title,
      body: notification.body || 'Something new is waiting for you in Tryst.',
      recipientName: recipient.display_name,
      link: notification.link || '/',
      ctaLabel: notification.type === 'date_created' ? 'See the date' : 'Open Tryst'
    });

    const result = await sendEmail({
      to: recipient.email,
      subject: email.subject,
      html: email.html,
      text: email.text
    });

    if (result.ok) {
      await admin
        .from('notifications')
        .update({ email_sent_at: new Date().toISOString(), email_error: null })
        .eq('id', notification.id);
      return json({ sent: true });
    }

    await admin
      .from('notifications')
      .update({ email_error: result.error || 'Unknown email error' })
      .eq('id', notification.id);
    return json({ sent: false, error: result.error }, 502);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
