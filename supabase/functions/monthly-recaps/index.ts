// Runs daily shortly after midnight Asia/Manila and sends a recap on the first
// day of each month for completed dates from the month that just ended.
import { handleOptions, json } from '../_shared/cors.ts';
import { adminClient } from '../_shared/supabase.ts';
import { notificationEmail, sendEmail } from '../_shared/email.ts';
import { sendPushToUser } from '../_shared/push.ts';

interface CompletedDate {
  id: string;
  couple_id: string;
  media: Array<{ id: string }> | null;
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== 'POST' && req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  const cronSecret = Deno.env.get('CRON_SECRET');
  const headerSecret = req.headers.get('x-cron-secret');
  const bearer = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const authorized = (Boolean(cronSecret) && headerSecret === cronSecret) || (Boolean(serviceKey) && bearer === serviceKey);
  if (!authorized) return json({ error: 'Unauthorized' }, 401);

  try {
    const now = new Date();
    const localParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(now);
    const part = (name: string) => localParts.find((entry) => entry.type === name)?.value ?? '';
    const year = Number(part('year'));
    const month = Number(part('month'));
    const day = Number(part('day'));
    if (day !== 1) return json({ skipped: true, reason: 'Monthly recaps run on the first day of the Manila month.' });

    // Convert midnight Manila on the first of the previous/current month to UTC.
    const manilaOffsetMs = 8 * 60 * 60 * 1000;
    const previousMonth = new Date(Date.UTC(year, month - 2, 1));
    const from = new Date(previousMonth.getTime() - manilaOffsetMs);
    const to = new Date(Date.UTC(year, month - 1, 1) - manilaOffsetMs);
    const period = `${previousMonth.getUTCFullYear()}-${String(previousMonth.getUTCMonth() + 1).padStart(2, '0')}`;
    const periodLabel = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Manila', month: 'long', year: 'numeric' }).format(previousMonth);

    const admin = adminClient();
    const { data: dates, error } = await admin
      .from('dates')
      .select('id, couple_id, media(id)')
      .eq('status', 'completed')
      .gte('completed_at', from.toISOString())
      .lt('completed_at', to.toISOString())
      .returns<CompletedDate[]>();
    if (error) return json({ error: error.message }, 500);
    if (!dates?.length) return json({ period, processed: 0, notifications: 0 });

    const byCouple = new Map<string, CompletedDate[]>();
    for (const date of dates) byCouple.set(date.couple_id, [...(byCouple.get(date.couple_id) ?? []), date]);

    let notifications = 0;
    let emailed = 0;
    let pushed = 0;
    for (const [coupleId, coupleDates] of byCouple) {
      const { data: members } = await admin.from('couple_members').select('user_id').eq('couple_id', coupleId);
      const photoCount = coupleDates.reduce((count, date) => count + (date.media?.length ?? 0), 0);
      const body = `${coupleDates.length} date${coupleDates.length === 1 ? '' : 's'} completed${photoCount ? `, with ${photoCount} photo${photoCount === 1 ? '' : 's'}` : ''}. Your ${periodLabel} memories are ready.`;
      const link = `/memories?month=${period}`;

      for (const member of members ?? []) {
        const dedupeKey = `monthly-recap-${period}-${coupleId}-${member.user_id}`;
        const { data: inserted } = await admin
          .from('notifications')
          .upsert({
            couple_id: coupleId,
            user_id: member.user_id,
            type: 'system',
            title: `Your ${periodLabel} memories are ready`,
            body,
            link,
            data: { month: period, completed_dates: coupleDates.length, photos: photoCount },
            dedupe_key: dedupeKey
          }, { onConflict: 'dedupe_key', ignoreDuplicates: true })
          .select('id')
          .maybeSingle();
        if (!inserted) continue;
        notifications += 1;

        const [{ data: profile }, { data: prefs }] = await Promise.all([
          admin.from('profiles').select('email, display_name').eq('id', member.user_id).maybeSingle(),
          admin.from('notification_preferences').select('email_enabled, push_enabled').eq('user_id', member.user_id).maybeSingle()
        ]);
        const emailAllowed = prefs?.email_enabled ?? true;
        const pushAllowed = prefs?.push_enabled ?? true;

        if (profile?.email && emailAllowed) {
          const email = notificationEmail({
            title: `Your ${periodLabel} memories are ready`,
            body,
            recipientName: profile.display_name,
            link,
            ctaLabel: 'Open our memories'
          });
          const result = await sendEmail({ to: profile.email, subject: email.subject, html: email.html, text: email.text });
          await admin.from('notifications').update(
            result.ok ? { email_sent_at: new Date().toISOString(), email_error: null } : { email_error: result.error || 'Email failed' }
          ).eq('id', inserted.id);
          if (result.ok) emailed += 1;
        }

        if (pushAllowed) {
          const result = await sendPushToUser(admin, member.user_id, {
            title: `Your ${periodLabel} memories are ready`,
            body,
            url: link,
            tag: inserted.id
          });
          await admin.from('notifications').update(
            result.sent > 0 ? { push_sent_at: new Date().toISOString(), push_error: null } : { push_error: result.error || 'Push failed' }
          ).eq('id', inserted.id);
          if (result.sent > 0) pushed += 1;
        }
      }
    }

    return json({ period, processed: dates.length, notifications, emailed, pushed });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
