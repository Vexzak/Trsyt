import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.45.4';

export function getEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/** Service-role client. NEVER return this or its key to the client. */
export function adminClient(): SupabaseClient {
  return createClient(getEnv('SUPABASE_URL'), getEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

/** Resolve the calling user from the Authorization header. */
export async function getAuthedUser(req: Request): Promise<User | null> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return null;
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) return null;

  const admin = adminClient();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

export async function isCoupleMember(
  admin: SupabaseClient,
  userId: string,
  coupleId: string
): Promise<boolean> {
  const { data } = await admin
    .from('couple_members')
    .select('id')
    .eq('couple_id', coupleId)
    .eq('user_id', userId)
    .maybeSingle();
  return Boolean(data);
}
