export type Role = 'superuser' | 'member';
export type MemberRole = 'owner' | 'partner';
export type LocationCategory = 'upcoming' | 'saved' | 'dream';
export type StoredLocationCategory = LocationCategory | 'visited' | 'hold';
export type DateStatus = 'planned' | 'upcoming' | 'completed' | 'rescheduled' | 'cancelled';
export type NotificationType =
  | 'date_created'
  | 'date_rescheduled'
  | 'date_cancelled'
  | 'date_reminder'
  | 'location_added'
  | 'photos_added'
  | 'note_added'
  | 'dream_added'
  | 'security'
  | 'system';

export interface Profile {
  id: string;
  email: string;
  display_name: string;
  role: Role;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Couple {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface CoupleMember {
  id: string;
  couple_id: string;
  user_id: string;
  member_role: MemberRole;
  joined_at: string;
}

export interface Invite {
  id: string;
  couple_id: string;
  email: string;
  token: string;
  invited_by: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export interface LocationRow {
  id: string;
  couple_id: string;
  created_by: string;
  name: string;
  address: string | null;
  description: string | null;
  why_here: string | null;
  country: string | null;
  category: StoredLocationCategory;
  latitude: number | null;
  longitude: number | null;
  estimated_budget: number | null;
  target_date: string | null;
  converted_at: string | null;
  converted_date_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DateRow {
  id: string;
  couple_id: string;
  location_id: string | null;
  created_by: string;
  title: string;
  description: string | null;
  starts_at: string;
  status: DateStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MediaRow {
  id: string;
  couple_id: string;
  location_id: string | null;
  date_id: string | null;
  uploaded_by: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  caption: string | null;
  sort_order: number;
  created_at: string;
}

export interface MusicRow {
  id: string;
  couple_id: string;
  location_id: string | null;
  date_id: string | null;
  created_by: string;
  title: string;
  artist: string | null;
  source: 'upload' | 'youtube';
  storage_path: string | null;
  youtube_url: string | null;
  cover_path: string | null;
  created_at: string;
}

export interface NoteRow {
  id: string;
  couple_id: string;
  location_id: string | null;
  date_id: string | null;
  author_id: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface FavoriteRow {
  id: string;
  couple_id: string;
  user_id: string;
  location_id: string | null;
  date_id: string | null;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  couple_id: string;
  user_id: string;
  actor_id: string | null;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  data: Record<string, unknown>;
  dedupe_key: string | null;
  read_at: string | null;
  email_sent_at: string | null;
  email_error: string | null;
  push_sent_at: string | null;
  push_error: string | null;
  created_at: string;
}

export interface ActivityLogRow {
  id: string;
  couple_id: string;
  user_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  couple_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  failure_count: number;
  last_failure_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LoginEventRow {
  id: string;
  user_id: string | null;
  email: string | null;
  session_id: string | null;
  event_type: string;
  device_label: string | null;
  browser: string | null;
  os: string | null;
  user_agent: string | null;
  is_recognized: boolean;
  is_new_device: boolean;
  alert_sent_at: string | null;
  alert_error: string | null;
  revoked_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface NotificationPreferences {
  user_id: string;
  email_enabled: boolean;
  push_enabled: boolean;
  new_dates: boolean;
  new_locations: boolean;
  new_media: boolean;
  new_notes: boolean;
  reminders: boolean;
  updated_at: string;
}

export interface ActiveSession {
  id: string;
  user_id: string;
  email: string;
  display_name: string;
  role: Role;
  created_at: string;
  updated_at: string;
  not_after: string | null;
  user_agent: string | null;
  ip: string | null;
}

export interface LocationWithMeta extends LocationRow {
  media: MediaRow[];
  nextDate?: DateRow | null;
  favorite?: boolean;
}

export interface DateWithMeta extends DateRow {
  location?: Pick<LocationRow, 'id' | 'name' | 'address' | 'category'> | null;
  media: MediaRow[];
  notes?: NoteRow[];
  favorite?: boolean;
}
