import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { logSecurityEvent } from '../lib/security';
import type { CoupleMember, Profile } from '../types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  coupleId: string | null;
  members: CoupleMember[];
  partner: Profile | null;
  loading: boolean;
  isSuperuser: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [members, setMembers] = useState<CoupleMember[]>([]);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const loggedSessionRef = useRef<string | null>(null);

  const loadProfile = useCallback(async (userId: string) => {
    const { data: prof, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (error || !prof) {
      setProfile(null);
      setMembers([]);
      setPartner(null);
      return;
    }
    setProfile(prof as Profile);

    const { data: mine } = await supabase
      .from('couple_members')
      .select('couple_id')
      .eq('user_id', userId)
      .maybeSingle();

    const { data: memberRows } = mine?.couple_id
      ? await supabase.from('couple_members').select('*').eq('couple_id', mine.couple_id)
      : { data: [] };

    const list = (memberRows as CoupleMember[] | null) ?? [];
    setMembers(list);

    const partnerId = list.find((m) => m.user_id !== userId)?.user_id;
    if (partnerId) {
      const { data: partnerProfile } = await supabase.from('profiles').select('*').eq('id', partnerId).maybeSingle();
      setPartner((partnerProfile as Profile | null) ?? null);
    } else {
      setPartner(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const s = data.session;
    setSession(s);
    if (s?.user) await loadProfile(s.user.id);
    else {
      setProfile(null);
      setMembers([]);
      setPartner(null);
    }
  }, [loadProfile]);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }
      if (active) setLoading(false);
    };
    void bootstrap();

    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!active) return;
      setSession(newSession);
      if (newSession?.user) {
        void loadProfile(newSession.user.id).then(() => {
          // Log a security login event once per Supabase session (not on token refresh).
          const sid = newSession.access_token.split('.')[1] ?? newSession.user.id;
          if (event === 'SIGNED_IN' && loggedSessionRef.current !== sid) {
            loggedSessionRef.current = sid;
            void logSecurityEvent('login');
          }
        });
      } else {
        setProfile(null);
        setMembers([]);
        setPartner(null);
        loggedSessionRef.current = null;
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    try {
      await logSecurityEvent('logout');
    } catch {
      // ignore
    }
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setMembers([]);
    setPartner(null);
  }, []);

  const coupleId = members[0]?.couple_id ?? null;

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      coupleId,
      members,
      partner,
      loading,
      isSuperuser: profile?.role === 'superuser',
      refresh,
      signOut
    }),
    [session, profile, coupleId, members, partner, loading, refresh, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
