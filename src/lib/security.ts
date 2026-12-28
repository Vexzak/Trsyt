import { supabase } from './supabase';
import { getDeviceInfo } from './utils';

function sessionIdFromAccessToken(token: string | undefined): string | null {
  if (!token) return null;
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json.session_id === 'string' ? json.session_id : null;
  } catch {
    return null;
  }
}

export interface SecurityEventResult {
  event_id: string;
  is_new_device: boolean;
  is_recognized: boolean;
  needs_alert: boolean;
}

/**
 * Log a login/logout/password event for the signed-in user. The database
 * detects unfamiliar devices, creates the always-on in-app security
 * notification for the superuser, and we then trigger the email alert.
 */
export async function logSecurityEvent(
  eventType: 'login' | 'logout' | 'password_change' | 'password_reset' | 'session_revoked'
): Promise<SecurityEventResult | null> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData.session;
    if (!session?.user) return null;

    const device = getDeviceInfo();
    const sessionId = sessionIdFromAccessToken(session.access_token);

    const { data, error } = await supabase.rpc('log_security_event', {
      p_event_type: eventType,
      p_session_id: sessionId,
      p_device_label: device.device_label,
      p_browser: device.browser,
      p_os: device.os,
      p_user_agent: device.user_agent,
      p_metadata: { path: window.location.pathname }
    });

    if (error || !data) return null;
    const result = data as SecurityEventResult;

    if (result.needs_alert) {
      void supabase.functions
        .invoke('security-alert', { body: { event_id: result.event_id } })
        .catch(() => undefined);
    }
    return result;
  } catch (err) {
    console.warn('[tryst] security event log failed:', err);
    return null;
  }
}

/** Log failed logins / blocked signups server-side (no session required). */
export async function logAnonymousSecurityEvent(
  type: 'failed_login' | 'unauthorized_signup',
  email: string
): Promise<void> {
  try {
    const device = getDeviceInfo();
    await supabase.functions.invoke('security-alert', {
      body: { type, email, ...device }
    });
  } catch {
    // Best-effort: never expose whether an account exists.
  }
}

export function getCurrentSessionId(accessToken: string | undefined): string | null {
  return sessionIdFromAccessToken(accessToken);
}
