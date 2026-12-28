import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNow, isToday, isTomorrow, isPast, isSameDay } from 'date-fns';
import type { DateStatus, LocationCategory, StoredLocationCategory } from '../types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(value: string | Date, pattern = 'MMMM d, yyyy') {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, pattern);
}

export function formatDateTime(value: string | Date) {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, 'MMM d, yyyy · h:mm a');
}

export function formatTime(value: string | Date) {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, 'h:mm a');
}

export function timeAgo(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return formatDistanceToNow(d, { addSuffix: true });
}

/** Convert an ISO timestamp to a value usable by <input type="datetime-local">. */
export function toDateTimeLocal(value: string | Date | null | undefined): string {
  if (!value) return '';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function toDateInput(value: string | null | undefined): string {
  if (!value) return '';
  return value.slice(0, 10);
}

export function fromDateTimeLocal(value: string): string {
  return new Date(value).toISOString();
}

export function getGreeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function truncate(text: string, max = 120): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

export function parseYouTubeId(url: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return id && /^[\w-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (u.pathname === '/watch') {
        const id = u.searchParams.get('v');
        return id && /^[\w-]{11}$/.test(id) ? id : null;
      }
      const match = u.pathname.match(/^\/(embed|shorts|live)\/([\w-]{11})/);
      if (match) return match[2];
    }
    return null;
  } catch {
    return null;
  }
}

export interface DeviceInfo {
  device_label: string;
  browser: string;
  os: string;
  user_agent: string;
}

/** Lightweight, non-invasive user-agent parsing (no fingerprinting). */
export function getDeviceInfo(): DeviceInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let browser = 'Unknown browser';
  let os = 'Unknown OS';
  let device = 'Unknown device';

  if (/iPhone/i.test(ua)) {
    device = 'iPhone';
    os = 'iOS';
  } else if (/iPad/i.test(ua)) {
    device = 'iPad';
    os = 'iPadOS';
  } else if (/Macintosh/i.test(ua)) {
    device = 'Mac';
    os = 'macOS';
  } else if (/Android/i.test(ua)) {
    device = 'Android device';
    os = 'Android';
  } else if (/Windows/i.test(ua)) {
    device = 'Windows PC';
    os = 'Windows';
  } else if (/Linux/i.test(ua)) {
    device = 'Linux computer';
    os = 'Linux';
  }

  if (/CriOS/i.test(ua)) browser = 'Chrome';
  else if (/EdgiOS|Edg\//i.test(ua)) browser = 'Edge';
  else if (/FxiOS|Firefox/i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return { device_label: device, browser, os, user_agent: ua };
}

export const CATEGORY_META: Record<
  LocationCategory,
  { label: string; color: string; pin: string; badge: string; ring: string }
> = {
  upcoming: {
    label: 'Upcoming date',
    color: '#D6336C',
    pin: '#D6336C',
    badge: 'bg-rose-100 text-rose-700',
    ring: 'ring-rose-300'
  },
  saved: {
    label: 'Bucket list',
    color: '#8A6FC0',
    pin: '#8A6FC0',
    badge: 'bg-blue-100 text-blue-700',
    ring: 'ring-blue-300'
  },
  dream: {
    label: 'Dream destination',
    color: '#C9974A',
    pin: '#C9974A',
    badge: 'bg-amber-100 text-amber-800',
    ring: 'ring-amber-300'
  }
};

export function normalizeLocationCategory(category: StoredLocationCategory): LocationCategory {
  return category === 'visited' || category === 'hold' ? 'saved' : category;
}

export const DATE_STATUS_META: Record<DateStatus, { label: string; badge: string; dot: string }> = {
  planned: { label: 'Planned', badge: 'bg-rose-100 text-rose-700', dot: '#D6336C' },
  // Older dates may still be saved as 'upcoming'; they are shown as planned.
  upcoming: { label: 'Planned', badge: 'bg-rose-100 text-rose-700', dot: '#D6336C' },
  completed: { label: 'Completed', badge: 'bg-sage-100 text-sage-700', dot: '#5E8C6A' },
  rescheduled: { label: 'Rescheduled', badge: 'bg-blue-100 text-blue-700', dot: '#8A6FC0' },
  cancelled: { label: 'Cancelled', badge: 'bg-stone-200 text-stone-600', dot: '#A98C98' }
};

/** Statuses offered in forms and legends. */
export const DATE_STATUS_CHOICES = (Object.keys(DATE_STATUS_META) as DateStatus[]).filter((s) => s !== 'upcoming');

export function dateStatusColor(status: DateStatus): string {
  return DATE_STATUS_META[status]?.dot ?? '#A98C98';
}

export function isDateUpcoming(date: { starts_at: string; status: DateStatus }): boolean {
  return (
    (date.status === 'planned' || date.status === 'upcoming') &&
    !isPast(new Date(date.starts_at)) &&
    !isToday(new Date(date.starts_at))
  );
}

export function isDateActive(date: { starts_at: string; status: DateStatus }): boolean {
  return (date.status === 'planned' || date.status === 'upcoming') && !isPast(new Date(date.starts_at));
}

export function dayLabel(date: Date): string {
  if (isToday(date)) return 'Today';
  if (isTomorrow(date)) return 'Tomorrow';
  return format(date, 'EEE, MMM d');
}

export function sameDay(a: string | Date, b: string | Date): boolean {
  return isSameDay(typeof a === 'string' ? new Date(a) : a, typeof b === 'string' ? new Date(b) : b);
}

export function friendlyError(error: unknown): string {
  if (!error) return 'Something went wrong.';
  if (typeof error === 'string') return error;
  const e = error as { message?: string; code?: string; error_description?: string };
  const msg = e.message || e.error_description || 'Something went wrong.';
  if (msg.includes('TRYST_INVITE_ONLY')) return 'Registration is invitation-only.';
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.';
  if (msg.includes('Email not confirmed')) return 'Please verify your email before signing in.';
  if (msg.includes('Forbidden')) return 'You do not have permission to do that.';
  return msg;
}
