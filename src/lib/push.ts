import { supabase } from './supabase';
import { getDeviceInfo } from './utils';

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return buffer;
}

export function getVapidPublicKey(): string | null {
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  return key && key.trim().length > 20 ? key.trim() : null;
}

/**
 * Request notification permission and register this browser's Web Push
 * subscription. Requires HTTPS (or localhost) and, on iOS 16.4+, the PWA to be
 * installed to the Home Screen.
 */
export async function enablePushNotifications(coupleId: string, userId: string): Promise<{ ok: boolean; message: string }> {
  if (!pushSupported()) {
    if (isIOS() && !isStandalone()) {
      return { ok: false, message: 'On iPhone, add Tryst to your Home Screen first (Share → Add to Home Screen), then enable push from the installed app.' };
    }
    return { ok: false, message: 'Push notifications are not supported on this browser.' };
  }

  const vapidKey = getVapidPublicKey();
  if (!vapidKey) {
    return { ok: false, message: 'Push is not configured yet (VITE_VAPID_PUBLIC_KEY is missing).' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, message: 'Notification permission was not granted.' };
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey)
    });
  }

  const json = subscription.toJSON();
  const endpoint = json.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) {
    return { ok: false, message: 'Could not read the push subscription from this browser.' };
  }

  const device = getDeviceInfo();
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      couple_id: coupleId,
      endpoint,
      p256dh,
      auth,
      user_agent: device.user_agent
    },
    { onConflict: 'endpoint' }
  );

  if (error) return { ok: false, message: error.message };
  return { ok: true, message: 'Push notifications are enabled on this device.' };
}

export async function disablePushNotifications(): Promise<{ ok: boolean; message: string }> {
  if (!pushSupported()) return { ok: true, message: 'Push is not enabled on this browser.' };
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) {
    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();
    await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
  }
  return { ok: true, message: 'Push notifications are turned off on this device.' };
}

export async function hasActivePushSubscription(): Promise<boolean> {
  if (!pushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    return Boolean(subscription);
  } catch {
    return false;
  }
}
