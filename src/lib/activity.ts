import { supabase } from './supabase';

export async function logActivity(params: {
  coupleId: string;
  userId: string;
  action: string;
  entityType?: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await supabase.from('activity_logs').insert({
    couple_id: params.coupleId,
    user_id: params.userId,
    action: params.action,
    entity_type: params.entityType ?? null,
    entity_id: params.entityId ?? null,
    summary: params.summary,
    metadata: params.metadata ?? {}
  });
  if (error) console.warn('[tryst] activity log failed:', error.message);
}
