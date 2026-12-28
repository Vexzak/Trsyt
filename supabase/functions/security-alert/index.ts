// Tryst — security-alert
// ALWAYS-ON security notifications for the superuser: in-app + email.
// Never gated by notification preferences. Supports two modes:
//   1. { event_id } — a login_events row created by log_security_event RPC.
//   2. { type: 'failed_login' | 'unauthorized_signup', email, ... } — anonymous
//      events logged server-side with the service role.
import { handleOptions, json } from '../_shared/cors.ts';
import { adminClient, getAuthedUser, isCoupleMember } from '../_shared/supabase.ts';
import { securityAlertEmail, sendEmail } from '../_shared/email.ts';

const SUPERUSER_EMAIL = (Deno.env.get('SUPERUSER_EMAIL') || 'iamprogod17@gmail.com').toLowerCase();

interface LoginEvent {
  id: string;
  user_id: string | null;
  email: string | null;
  session_id: string | null;
  event_type: string;
  device_label: string | null;
  browser: string | null;
  os: string | null;
  is_new_device: boolean;
  alert_sent_at: string | null;
  created_at: string;
}

async function findSuperusers(admin: ReturnType<typeof adminClient>) {
  const { data } = await admin
    .from('profiles')
    .select('id, email, display_name, role')
    .eq('role', 'superuser');
  if (data && data.length > 0) return data;
  return [{ id: null as string | null, email: SUPERUSER_EMAIL, display_name: 'Superuser', role: 'superuser' }];
}

async function sendAlert(params: {
  admin: ReturnType<typeof adminClient>;
  event: LoginEvent;
  coupleId: string | null;
  eventLabel: string;
  title: string;
}) {
  const { admin, event, coupleId, eventLabel, title } = params;
  const superusers = await findSuperusers(admin);
  let emailed = false;
  let emailError: string | null = null;

  for (const su of superusers) {
    // In-app notification (dedupe ensures one per event per superuser).
    if (su.id && coupleId) {
      await admin.from('notifications').upsert(
        {
          couple_id: coupleId,
          user_id: su.id,
          actor_id: event.user_id,
          type: 'security',
          title,
          body: `${event.email || 'An account'} · ${event.device_label || 'Unknown device'} · ${event.browser || 'Unknown browser'}`,
          link: '/security',
          data: { event_id: event.id, event_type: event.event_type },
          dedupe_key: `security-event-${event.id}`
        },
        { onConflict: 'dedupe_key', ignoreDuplicates: true }
      );
    }

    const email = securityAlertEmail({
      accountEmail: event.email || 'Unknown account',
      device: event.device_label || 'Unknown device',
      browser: event.browser || 'Detected browser',
      os: event.os || '',
      time: new Date(event.created_at).toUTCString(),
      eventLabel
    });

    const result = await sendEmail({
      to: su.email || SUPERUSER_EMAIL,
      subject: email.subject,
      html: email.html,
      text: email.text
    });
    if (result.ok) emailed = true;
    else emailError = result.error || 'Email failed';
  }

  await admin
    .from('login_events')
    .update({ alert_sent_at: emailed ? new Date().toISOString() : null, alert_error: emailError })
    .eq('id', event.id);

  return { emailed, emailError };
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const body = await req.json();
    const admin = adminClient();

    // ── Mode 1: existing event_id from log_security_event ───────────────────
    if (body.event_id) {
      const user = await getAuthedUser(req);
      if (!user) return json({ error: 'Unauthorized' }, 401);

      const { data: event } = await admin
        .from('login_events')
        .select('id, user_id, email, session_id, event_type, device_label, browser, os, is_new_device, alert_sent_at, created_at')
        .eq('id', body.event_id)
        .maybeSingle<LoginEvent>();

      if (!event) return json({ error: 'Event not found' }, 404);

      // Caller must be the account in the event or their partner.
      let coupleId: string | null = null;
      if (event.user_id) {
        const { data: membership } = await admin
          .from('couple_members')
          .select('couple_id')
          .eq('user_id', event.user_id)
          .maybeSingle();
        coupleId = membership?.couple_id ?? null;
        if (event.user_id !== user.id) {
          if (!coupleId || !(await isCoupleMember(admin, user.id, coupleId))) {
            return json({ error: 'Forbidden' }, 403);
          }
        }
      }

      if (event.alert_sent_at) {
        return json({ skipped: true, reason: 'Alert already sent' });
      }

      const isPassword = event.event_type === 'password_change' || event.event_type === 'password_reset';
      const label = isPassword
        ? 'A Tryst account password was changed.'
        : 'A new device has accessed your Tryst account.';
      const title = isPassword ? 'Password changed' : 'New device signed in';

      const { emailed, emailError } = await sendAlert({
        admin,
        event,
        coupleId,
        eventLabel: label,
        title
      });

      return json({ sent: emailed, emailError });
    }

    // ── Mode 2: anonymous server-logged security events ─────────────────────
    const type = body.type;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '';

    if (type !== 'failed_login' && type !== 'unauthorized_signup') {
      return json({ error: 'event_id or a supported type is required' }, 400);
    }
    if (!email) return json({ error: 'email is required' }, 400);

    const { data: profile } = await admin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    const { data: event, error: insertError } = await admin
      .from('login_events')
      .insert({
        user_id: profile?.id ?? null,
        email,
        event_type: type,
        device_label: typeof body.device_label === 'string' ? body.device_label.slice(0, 120) : 'Unknown device',
        browser: typeof body.browser === 'string' ? body.browser.slice(0, 120) : 'Unknown browser',
        os: typeof body.os === 'string' ? body.os.slice(0, 120) : null,
        user_agent: typeof body.user_agent === 'string' ? body.user_agent.slice(0, 500) : null,
        is_recognized: false,
        is_new_device: type === 'unauthorized_signup',
        metadata: { source: 'client' }
      })
      .select('id, user_id, email, session_id, event_type, device_label, browser, os, is_new_device, alert_sent_at, created_at')
      .single<LoginEvent>();

    if (insertError || !event) return json({ error: insertError?.message || 'Could not log event' }, 500);

    if (type === 'unauthorized_signup') {
      let coupleId: string | null = null;
      const { data: anyCouple } = await admin.from('couples').select('id').limit(1).maybeSingle();
      coupleId = anyCouple?.id ?? null;
      const { emailed } = await sendAlert({
        admin,
        event,
        coupleId,
        eventLabel: 'An unauthorized registration attempt was blocked.',
        title: 'Blocked registration attempt'
      });
      return json({ logged: true, alerted: emailed });
    }

    // failed_login: alert after 3+ failures for the same email within 15 minutes.
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count } = await admin
      .from('login_events')
      .select('id', { count: 'exact', head: true })
      .eq('email', email)
      .eq('event_type', 'failed_login')
      .gte('created_at', since);

    if ((count ?? 0) >= 3) {
      let coupleId: string | null = null;
      if (event.user_id) {
        const { data: membership } = await admin
          .from('couple_members')
          .select('couple_id')
          .eq('user_id', event.user_id)
          .maybeSingle();
        coupleId = membership?.couple_id ?? null;
      }
      const { emailed } = await sendAlert({
        admin,
        event,
        coupleId,
        eventLabel: `Repeated failed login attempts (${count ?? 0} in 15 minutes) for ${email}.`,
        title: 'Repeated failed login attempts'
      });
      return json({ logged: true, alerted: emailed, attempts: count ?? 0 });
    }

    return json({ logged: true, alerted: false });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
