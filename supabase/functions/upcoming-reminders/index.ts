// Tryst — upcoming-reminders
// Scheduled function (run every 15–30 minutes via Supabase Cron / pg_cron).
// Finds dates starting within the next 24 hours, creates a deduplicated in-app
// reminder for each couple member, then sends email (Resend) + Web Push.
//
// Auth: requires `x-cron-secret: <CRON_SECRET>` header, or a service-role JWT.
import { handleOptions, json } from '../_shared/cors.ts';
import { adminClient } from '../_shared/supabase.ts';
import { notificationEmail, sendEmail } from '../_shared/email.ts';
import { sendPushToUser } from '../_shared/push.ts';

interface DateRow {
  id: string;
  couple_id: string;
  location_id: string | null;
  created_by: string;
  title: string;
  starts_at: string;
  status: string;
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== 'POST' && req.method !== 'GET') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const cronSecret = Deno.env.get('CRON_SECRET');
  const headerSecret = req.headers.get('x-cron-secret');
  const bearer = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const authorized =
    (Boolean(cronSecret) && headerSecret === cronSecret) ||
    (Boolean(serviceKey) && bearer === serviceKey);

  if (!authorized) return json({ error: 'Unauthorized' }, 401);

  try {
    const admin = adminClient();
    const now = new Date();
    const horizon = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const { data: dates, error } = await admin
      .from('dates')
      .select('id, couple_id, location_id, created_by, title, starts_at, status')
      .in('status', ['planned', 'upcoming'])
      .gte('starts_at', now.toISOString())
      .lte('starts_at', horizon.toISOString())
      .order('starts_at', { ascending: true })
      .returns<DateRow[]>();

    if (error) return json({ error: error.message }, 500);
    if (!dates || dates.length === 0) return json({ processed: 0, notifications: 0 });

    let created = 0;
    let emailed = 0;
    let pushed = 0;

    for (const d of dates) {
      const { data: members } = await admin
        .from('couple_members')
        .select('user_id')
        .eq('couple_id', d.couple_id);

      const { data: location } = d.location_id
        ? await admin.from('locations').select('name').eq('id', d.location_id).maybeSingle()
        : { data: null };

      const when = new Date(d.starts_at);
      const hoursAway = (when.getTime() - now.getTime()) / (60 * 60 * 1000);
      const relative = hoursAway <= 1 ? 'in less than an hour' : hoursAway <= 24 ? 'tomorrow' : 'soon';

      for (const m of members || []) {
        const dedupeKey = `date-reminder-${d.id}-${m.user_id}-${d.starts_at}`;
        const body = `${d.title}${location?.name ? ` at ${location.name}` : ''} is ${relative}.`;

        const { data: inserted } = await admin
          .from('notifications')
          .upsert(
            {
              couple_id: d.couple_id,
              user_id: m.user_id,
              type: 'date_reminder',
              title: 'Your date is coming up!',
              body,
              link: `/calendar/${d.id}`,
              data: { date_id: d.id },
              dedupe_key: dedupeKey
            },
            { onConflict: 'dedupe_key', ignoreDuplicates: true }
          )
          .select('id, title, body, link')
          .maybeSingle();

        if (!inserted) continue; // already reminded
        created += 1;

        const { data: profile } = await admin
          .from('profiles')
          .select('email, display_name')
          .eq('id', m.user_id)
          .maybeSingle();
        const { data: prefs } = await admin
          .from('notification_preferences')
          .select('email_enabled, push_enabled, reminders')
          .eq('user_id', m.user_id)
          .maybeSingle();

        const emailAllowed = (prefs?.reminders ?? true) && (prefs?.email_enabled ?? true);
        const pushAllowed = (prefs?.reminders ?? true) && (prefs?.push_enabled ?? true);

        if (profile?.email && emailAllowed) {
          const email = notificationEmail({
            title: '⏰ Your date is coming up!',
            body,
            recipientName: profile.display_name,
            link: `/calendar/${d.id}`,
            ctaLabel: 'View the date'
          });
          const res = await sendEmail({ to: profile.email, subject: email.subject, html: email.html, text: email.text });
          await admin
            .from('notifications')
            .update(
              res.ok
                ? { email_sent_at: new Date().toISOString(), email_error: null }
                : { email_error: res.error || 'Email failed' }
            )
            .eq('id', inserted.id);
          if (res.ok) emailed += 1;
        }

        if (pushAllowed) {
          const res = await sendPushToUser(admin, m.user_id, {
            title: '⏰ Your date is coming up!',
            body,
            url: `/calendar/${d.id}`,
            tag: inserted.id
          });
          await admin
            .from('notifications')
            .update(
              res.sent > 0
                ? { push_sent_at: new Date().toISOString(), push_error: null }
                : { push_error: res.error || 'Push failed' }
            )
            .eq('id', inserted.id);
          if (res.sent > 0) pushed += 1;
        }
      }
    }

    return json({ processed: dates.length, notifications: created, emailed, pushed });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
