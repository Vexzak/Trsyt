import { supabase } from './supabase';
import type { NotificationType } from '../types';

export interface NotifyInput {
  coupleId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  data?: Record<string, unknown>;
  dedupeKey?: string;
}

/**
 * Create an in-app notification for the other couple member, then trigger
 * email + push delivery through the Edge Functions. Delivery is best-effort:
 * failures are recorded on the notification row and never block the UI action.
 */
export async function notifyPartner(input: NotifyInput): Promise<void> {
  try {
    const { data: members, error: membersError } = await supabase
      .from('couple_members')
      .select('user_id')
      .eq('couple_id', input.coupleId);
    if (membersError || !members) return;

    const recipients = members.map((m) => m.user_id).filter((id) => id !== input.actorId);
    if (recipients.length === 0) return;

    for (const userId of recipients) {
      const dedupeKey = input.dedupeKey ? `${input.dedupeKey}:${userId}` : null;
      const { data: notification, error } = await supabase
        .from('notifications')
        .insert({
          couple_id: input.coupleId,
          user_id: userId,
          actor_id: input.actorId,
          type: input.type,
          title: input.title,
          body: input.body,
          link: input.link ?? null,
          data: input.data ?? {},
          dedupe_key: dedupeKey
        })
        .select('id')
        .maybeSingle();

      // Duplicate dedupe key → already notified, skip delivery.
      if (error || !notification) continue;

      void supabase.functions
        .invoke('send-notification', { body: { notification_id: notification.id } })
        .catch(() => undefined);
      void supabase.functions
        .invoke('push-notification', { body: { notification_id: notification.id } })
        .catch(() => undefined);
    }
  } catch (err) {
    console.warn('[tryst] notification dispatch failed:', err);
  }
}
