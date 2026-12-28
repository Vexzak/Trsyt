import { useCallback, useEffect, useState } from 'react';
import { Activity as ActivityIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { formatDateTime, timeAgo } from '../lib/utils';
import type { ActivityLogRow, Profile } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Avatar } from '../components/ui/Avatar';

export default function ActivityPage() {
  const { coupleId } = useAuth();
  const [logs, setLogs] = useState<ActivityLogRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!coupleId) return;
    const [logsRes, profilesRes] = await Promise.all([
      supabase.from('activity_logs').select('*').eq('couple_id', coupleId).order('created_at', { ascending: false }).limit(150),
      supabase.from('profiles').select('*')
    ]);
    setLogs((logsRes.data as ActivityLogRow[] | null) ?? []);
    const map: Record<string, Profile> = {};
    for (const p of (profilesRes.data as Profile[] | null) ?? []) map[p.id] = p;
    setProfiles(map);
    setLoading(false);
  }, [coupleId]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtime('activity_logs', coupleId, load);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Activity" subtitle="Our shared story, one moment at a time" backTo="/" />

      {loading ? (
        <PageSkeleton label="Reading our story…" />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={ActivityIcon}
          title="No activity yet"
          description="Pin a place, plan a date, or upload a photo and it will show up here."
        />
      ) : (
        <ol className="relative ml-4 space-y-4 border-l border-beige pl-5">
          {logs.map((log) => {
            const actor = log.user_id ? profiles[log.user_id] : null;
            return (
              <li key={log.id} className="relative">
                <span className="absolute -left-[33px] top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white ring-2 ring-beige">
                  <span className="h-2 w-2 rounded-full bg-rose-400" />
                </span>
                <div className="rounded-2xl border border-beige bg-white/80 p-3.5 shadow-card">
                  <div className="flex items-start gap-3">
                    <Avatar name={actor?.display_name || '?'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-snug text-charcoal">{log.summary}</p>
                      <p className="mt-1 text-[11px] text-charcoal-muted" title={formatDateTime(log.created_at)}>
                        {actor?.display_name || 'Someone'} · {timeAgo(log.created_at)}
                      </p>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
