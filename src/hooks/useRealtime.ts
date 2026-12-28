import { useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';

/**
 * Subscribe to postgres_changes for a couple-scoped table and call `onChange`
 * whenever a row is inserted/updated/deleted. RLS still governs what is sent.
 */
export function useRealtime(
  table: string,
  coupleId: string | null | undefined,
  onChange: () => void,
  enabled = true
): void {
  const handlerRef = useRef(onChange);
  handlerRef.current = onChange;

  useEffect(() => {
    if (!coupleId || !enabled) return;
    const channelName = `tryst:${table}:${coupleId}:${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `couple_id=eq.${coupleId}` },
        () => handlerRef.current()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [table, coupleId, enabled]);
}
