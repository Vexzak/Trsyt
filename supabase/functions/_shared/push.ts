import webpush from 'npm:web-push@3.6.7';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.45.4';

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export function configureVapid(): boolean {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  const subject = Deno.env.get('VAPID_SUBJECT') || 'mailto:iamprogod17@gmail.com';
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

/** Send a push to every stored subscription for a user. Removes dead endpoints. */
export async function sendPushToUser(
  admin: SupabaseClient,
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number; error?: string }> {
  if (!configureVapid()) {
    return { sent: 0, failed: 0, error: 'VAPID keys are not configured' };
  }

  const { data: subs, error } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth, failure_count')
    .eq('user_id', userId);

  if (error) return { sent: 0, failed: 0, error: error.message };
  if (!subs || subs.length === 0) return { sent: 0, failed: 0, error: 'No push subscriptions' };

  let sent = 0;
  let failed = 0;
  let lastError: string | undefined;

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
        { TTL: 3600, urgency: 'normal' }
      );
      sent += 1;
      await admin
        .from('push_subscriptions')
        .update({ failure_count: 0, last_failure_at: null })
        .eq('id', sub.id);
    } catch (err: unknown) {
      failed += 1;
      const status = (err as { statusCode?: number }).statusCode;
      lastError = err instanceof Error ? err.message : 'Push failed';
      if (status === 404 || status === 410) {
        await admin.from('push_subscriptions').delete().eq('id', sub.id);
      } else {
        await admin
          .from('push_subscriptions')
          .update({
            failure_count: (sub.failure_count ?? 0) + 1,
            last_failure_at: new Date().toISOString()
          })
          .eq('id', sub.id);
      }
    }
  }

  return { sent, failed, error: failed > 0 ? lastError : undefined };
}
