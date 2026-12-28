# Tryst — Shared Couples Date Planner & Memory PWA

> **Two hearts. Countless places. One story.**

Tryst is a private, invitation-only Progressive Web App for **exactly two people**. It combines an interactive map, a shared calendar, dream destinations, a memories archive, music, private notes, email + Web Push notifications, and always-on security alerts for new-device logins.

---

## Table of contents

1. [What's included](#whats-included)
2. [Tech stack](#tech-stack)
3. [Project structure](#project-structure)
4. [Local development](#local-development)
5. [Supabase setup](#supabase-setup)
6. [Bootstrap the superuser](#bootstrap-the-superuser)
7. [Invite the partner](#invite-the-partner)
8. [Edge Functions & secrets](#edge-functions--secrets)
9. [Resend email setup](#resend-email-setup)
10. [Web Push / VAPID setup](#web-push--vapid-setup)
11. [Upcoming date reminders (cron)](#upcoming-date-reminders-cron)
12. [Monthly memory recaps (cron)](#monthly-memory-recaps-cron)
13. [Deployment](#deployment)
14. [Installing the PWA on iPhone](#installing-the-pwa-on-iphone)
15. [Security model](#security-model)
16. [Notification events](#notification-events)
17. [Testing checklist](#testing-checklist)

---

## What's included

**Pages**

- **Home** — greeting, next-date hero with live countdown, map/calendar shortcuts, upcoming dates, dream destinations preview, recent activity.
- **Our Map** — Leaflet + OpenStreetMap, geocoding search (Nominatim), drop-a-pin / pick-on-map / use-my-location, colored pins, map/list toggle, category filters, favorites.
- **Location details** — swipeable photo carousel with reorder/delete, multi-image upload, info, "Why here?", date & countdown capsule, music (uploaded audio player + official YouTube embed), private notes, favorites, edit/delete.
- **Our Calendar** — responsive month view, multiple events per day, colored statuses, add/edit/reschedule/delete, event detail with photos/music/notes/status actions.
- **Dream Destinations** — gold pins, country, budget, target date, why-we-want-to-visit, and one-tap **convert to planned trip** without losing data.
- **Memories** — archive of completed dates with photos, notes, music, completion date, and contributor.
- **Upcoming Dates**, **Favorites**, **Notifications** (read/unread, timestamps, delivery errors), **Activity** (shared feed), **Security Activity** (superuser session revocation + login audit), **Settings** (profile, notification prefs, partner management, PWA install, push).
- **Auth** — email/password login, email verification, password reset, invitation-only onboarding, no public registration.

**Backend**

- PostgreSQL schema + RLS for `couples`, `profiles`, `couple_members`, `invites`, `locations`, `dates`, `media`, `music`, `notes`, `favorites`, `notifications`, `activity_logs`, `push_subscriptions`, `login_events`, `notification_preferences`.
- Signup allowlist trigger on `auth.users` (blocks any email that isn't the superuser or a pending invite).
- Server-side role assignment + role-escalation guard.
- Admin RPCs: invite/revoke invite, remove partner, list/revoke sessions, log security events, convert dream to trip.
- Private Storage bucket with couple-folder RLS.
- Edge Functions: `send-notification`, `security-alert`, `push-notification`, `upcoming-reminders`, `monthly-recaps`.
- PWA: `vite-plugin-pwa` (injectManifest), app-shell precache only, custom service worker with `push` / `notificationclick` handlers.

**Design**

Ivory, dusty rose, sage, beige, charcoal; Cormorant Garamond serif headings + Inter; rounded cards; capsule date pills; Lucide icons; mobile-first with iPhone safe areas, bottom nav, desktop/iPad sidebar; no horizontal overflow.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 3, React Router 6, Lucide icons |
| Maps | Leaflet + react-leaflet, OpenStreetMap tiles, Nominatim geocoding |
| Dates | date-fns |
| Backend | Supabase (Postgres, Auth, Storage, Realtime, Edge Functions/Deno) |
| Email | Resend (server-side only) |
| Push | Web Push + VAPID (`web-push` in Edge Functions) |
| PWA | vite-plugin-pwa + Workbox |

Tryst is **online-only**: it does not sync or cache private data offline. The service worker precaches only the static app shell; Supabase responses and private media are never cached.

---

## Project structure

```
tryst/
├── index.html
├── package.json
├── vite.config.ts
├── tailwind.config.js
├── postcss.config.js
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── .env.example
├── public/
│   ├── favicon.svg
│   └── icons/ (PWA icons, apple-touch-icon)
├── scripts/
│   └── bootstrap-users.mjs
├── src/
│   ├── main.tsx / App.tsx / index.css / sw.ts / vite-env.d.ts
│   ├── types/index.ts
│   ├── lib/         supabase, storage, utils, activity, notifications, security, geocoding, push
│   ├── contexts/    AuthContext, ToastContext
│   ├── hooks/       useCountdown, useRealtime, useSignedUrl, useUnreadCount, useOnlineStatus, useInstallPrompt
│   ├── components/
│   │   ├── ui/          Button, Card, Input, Badge, Modal, ConfirmDialog, Spinner, EmptyState, Avatar
│   │   ├── layout/      AppShell, Sidebar, BottomNav, PageHeader, navItems
│   │   ├── map/         MapView, LocationForm, LocationCard
│   │   ├── dates/       DateForm, DateCard
│   │   ├── media/       StorageImage, PhotoCarousel, ImageUploader, AudioPlayer, YouTubeEmbed, MusicManager
│   │   └── notes/       NotesPanel
│   └── pages/       Login, ResetPassword, AcceptInvite, Home, Map, LocationDetail, Calendar, DateDetail,
│                    Upcoming, Dreams, Memories, Favorites, Notifications, Activity, Security, Settings
└── supabase/
    ├── config.toml
    ├── migrations/
    │   ├── 0001_schema.sql
    │   ├── 0002_functions_triggers.sql
    │   ├── 0003_rls.sql
    │   ├── 0004_storage.sql
    │   └── 0005_bootstrap_superuser.sql
    └── functions/
        ├── _shared/ (cors, supabase, email, push)
        ├── send-notification/
        ├── security-alert/
        ├── push-notification/
        ├── upcoming-reminders/
        └── monthly-recaps/
```

---

## Local development

Requirements: Node 18+ (Node 20 recommended), npm, a Supabase project (or Supabase CLI + Docker).

```bash
npm install
cp .env.example .env
# edit .env with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev          # http://localhost:5173
npm run build        # type-check + production build into dist/
npm run preview      # preview production build
```

> **Note:** if the project directory is on a network/S3-backed mount, run `npm install` from a local disk location or copy the project to local disk first, then build. The delivered zip excludes `node_modules` and `dist`.

---

## Supabase setup

### 1. Create the project

1. Create a project at [supabase.com](https://supabase.com).
2. Copy **Project URL** and **anon/publishable key** into `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
3. Never put the `service_role` key in any `VITE_*` variable.

### 2. Run the migrations

**Option A — SQL Editor (quickest):** open **SQL Editor** and run each file in order:

1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_functions_triggers.sql`
3. `supabase/migrations/0003_rls.sql`
4. `supabase/migrations/0004_storage.sql`
5. `supabase/migrations/0005_bootstrap_superuser.sql`
6. `supabase/migrations/0006_app_scoped_auth_triggers.sql`

**Option B — Supabase CLI:**

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Migrations `0002` and `0006` create and scope triggers on `auth.users`. In hosted Supabase the SQL editor runs as `postgres`, which is permitted to do this. If your SQL editor reports a permissions error on `auth.users`, run the migrations via `supabase db push` or the dashboard migration tooling.

### 3. Auth settings

In **Authentication → URL Configuration**:

- **Site URL:** your production URL (e.g. `https://tryst.example.com`) or `http://localhost:5173` for local dev.
- **Redirect URLs:** add
  - `https://your-domain/reset-password`
  - `https://your-domain/login`
  - `https://your-domain/accept-invite`
  - (and the `http://localhost:5173/...` equivalents for local dev)

In **Authentication → Providers → Email**:

- Enable **Email** provider and **Confirm email**.
- Keep "Allow new users to sign up" **enabled**: signups tagged with `app=tryst` are checked server-side by the Tryst allowlist, while signups from other apps sharing the project pass through. Disabling signups entirely would also block invite acceptance through the public API.
- Optionally enable **Leaked password protection**.

### 4. Realtime

Migration `0005` adds the shared tables to the `supabase_realtime` publication. RLS still filters what each user receives.

### 5. Storage

Migration `0004` creates the private `tryst-media` bucket (50 MB limit, image + audio MIME types) and couple-scoped policies. File paths are `"<couple_id>/<folder>/<owner_id>/<uuid>.<ext>"`; only the two members of that couple can read or write them. Images/audio are displayed via short-lived signed URLs.

---

## Bootstrap the superuser

The owner account is **`iamprogod17@gmail.com`** and must receive the `SUPERUSER` role server-side. There are two ways:

### Option A — bootstrap script (recommended)

```bash
SUPABASE_URL=https://YOUR-PROJECT.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY \
SUPERUSER_EMAIL=iamprogod17@gmail.com \
SUPERUSER_PASSWORD='a-strong-password' \
PARTNER_EMAIL='partner@example.com' \
PARTNER_PASSWORD='another-strong-password' \
node scripts/bootstrap-users.mjs
```

The script creates a confirmed auth user, calls `bootstrap_superuser()` to assign the `SUPERUSER` role and create the couple, and (optionally) creates the partner from a pending invite.

### Option B — dashboard

1. **Authentication → Users → Add user** → `iamprogod17@gmail.com`, set a password, mark email confirmed.
2. Run `select public.bootstrap_superuser();` in the SQL Editor (or re-run `0005_bootstrap_superuser.sql`).
3. Sign in to Tryst — the trigger/function assigns `SUPERUSER`, creates the "Our Story" couple, and makes you the owner.

> **Security:** role assignment is done by database triggers/functions and guarded by `protect_profile_fields` (clients cannot change their own `role` or `email`). Frontend code never decides privileges from email strings; every policy and RPC checks `profiles.role` / couple membership server-side.

---

## Invite the partner

1. Sign in as the superuser.
2. Go to **Settings → Partner access**, enter her email, and tap **Create invite**.
3. Copy the generated link (`https://your-domain/accept-invite?token=...`) and send it to her.
4. She opens the link, sets her name and password, and verifies her email.
5. The `handle_new_user` trigger validates the pending invite, creates her `MEMBER` profile, adds her to the same couple, and marks the invite accepted.

Invites expire after 7 days and can be revoked from Settings. Only the two couple members can ever read or write couple data.

---

## Edge Functions & secrets

Deploy all five functions (from the project root, with the Supabase CLI linked):

```bash
supabase functions deploy send-notification
supabase functions deploy security-alert --no-verify-jwt
supabase functions deploy push-notification
supabase functions deploy upcoming-reminders --no-verify-jwt
supabase functions deploy monthly-recaps --no-verify-jwt
```

`security-alert`, `upcoming-reminders`, and `monthly-recaps` use their own authorization checks, hence `--no-verify-jwt`:

- `security-alert` accepts either an authenticated user's JWT (`{ event_id }` mode) or anonymous server-logged events (`{ type: 'failed_login' | 'unauthorized_signup', email }`).
- `upcoming-reminders` requires `x-cron-secret: <CRON_SECRET>` or the service-role bearer token.
- `monthly-recaps` also requires `x-cron-secret: <CRON_SECRET>` or the service-role bearer token.

Set secrets:

```bash
supabase secrets set \
  RESEND_API_KEY=re_xxxxxxxxxxxxxxxxx \
  RESEND_FROM_EMAIL="Tryst <hello@your-verified-domain.com>" \
  SUPERUSER_EMAIL=iamprogod17@gmail.com \
  APP_URL=https://your-domain.com \
  VAPID_PUBLIC_KEY=your-public-key \
  VAPID_PRIVATE_KEY=your-private-key \
  VAPID_SUBJECT=mailto:iamprogod17@gmail.com \
  CRON_SECRET=a-long-random-string
```

Supabase automatically provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. The service-role key exists only in the Edge Function runtime and the bootstrap script — never in the client bundle.

---

## Resend email setup

1. Create a [Resend](https://resend.com) account and an API key.
2. Verify your sending domain (or use `onboarding@resend.dev` for testing to your own address).
3. Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` as Edge Function secrets above.
4. Emails are sent by `send-notification` (ordinary notifications), `security-alert` (always-on security alerts), and the scheduled reminder/recap functions. Delivery success/failure is recorded on the notification row (`email_sent_at`, `email_error`) and on security events (`alert_sent_at`, `alert_error`).

Example security email subject: **Tryst Security Alert — New Login Detected** — includes account, device, browser, time, and a button to review active sessions.

---

## Web Push / VAPID setup

Generate a VAPID key pair:

```bash
npx web-push generate-vapid-keys
```

- Put the **public** key in the frontend `.env` as `VITE_VAPID_PUBLIC_KEY` (and in your hosting provider's env vars), then rebuild/redeploy.
- Put the **private** key (and the same public key) in Edge Function secrets: `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`.

In Tryst: **Settings → Notifications → Enable push on this device**. The browser requests permission, subscribes via the service worker, and stores the subscription in `push_subscriptions` (own-device RLS).

> **iOS:** Web Push requires **iOS 16.4+** and the PWA must be **installed to the Home Screen** (Safari → Share → Add to Home Screen). Push permission only works from the installed app, not a regular Safari tab. Tryst detects this and shows the right guidance.

---

## Upcoming date reminders (cron)

Schedule `upcoming-reminders` to run every 15–30 minutes. With `pg_cron` + `pg_net` enabled in Supabase:

```sql
select cron.schedule(
  'tryst-upcoming-reminders',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-PROJECT.supabase.co/functions/v1/upcoming-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR_CRON_SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

Alternatively use Supabase **Scheduled Functions** (Cron) pointing at `upcoming-reminders`. The function finds dates starting within 24 hours, creates one deduplicated reminder per member (`date-reminder-<date_id>-<user_id>-<starts_at>`), and sends email + push according to each user's preferences.

---

## Monthly memory recaps (cron)

Deploy `monthly-recaps` with the Edge Functions above, then schedule it daily at 16:05 UTC (12:05 AM Asia/Manila). It only sends on the first Manila day of the month, and creates one deduplicated recap notification per couple member for the month that just ended.

```sql
select cron.schedule(
  'tryst-monthly-recaps',
  '5 16 * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-PROJECT.supabase.co/functions/v1/monthly-recaps',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR_CRON_SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

The recap includes completed date and photo counts and opens Memories, where completed dates are grouped by month.

---

## Deployment

Any static host with SPA fallback works (Vercel, Netlify, Cloudflare Pages, etc.).

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **SPA rewrite:** all routes → `/index.html` (so `/map`, `/calendar/:id`, `/accept-invite` deep links work)
- **HTTPS is required** for service workers, PWA install, geolocation, and Web Push.
- Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`, and optionally `VITE_APP_URL` in the host's environment variables.
- Add your production domain to Supabase Auth **Site URL** and **Redirect URLs**.

---

## Installing the PWA on iPhone

1. Open the Tryst URL in **Safari** on iPhone (iOS 16.4+ for push).
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch Tryst from the Home Screen.
4. Go to **Settings → Notifications → Enable push on this device** and allow notifications.
5. Sign in; Tryst respects the notch/Dynamic Island safe areas and uses a bottom tab bar sized for one-handed use.

---

## Security model

- **Invitation-only:** `tryst_enforce_signup_allowlist` runs `BEFORE INSERT` on `auth.users` for accounts tagged with `app=tryst` and raises for any email other than the superuser or a pending, non-expired invite. Signup requests from other apps sharing the project pass through and are not provisioned as Tryst users. Unauthorized Tryst attempts are logged via the `security-alert` function (`unauthorized_signup`).
- **Role-based access control:** `profiles.role` is set by database triggers only. `protect_profile_fields` blocks clients from changing `role` or `email`. Admin RPCs check `is_superuser()`.
- **Row Level Security:** enabled and forced on all private tables. Every policy checks couple membership via `security definer` helpers (`current_couple_id`, `is_couple_member`, `shares_couple`, `is_superuser`). A third account cannot read or modify data even by calling the Supabase REST API directly.
- **Notifications:** users can read/update only their own notifications; inserts are allowed only for members of the same couple. `dedupe_key` prevents duplicates. Delivery timestamps/errors are recorded.
- **Storage:** private bucket; policies restrict read/write/delete to the couple folder matching the caller's couple. No public URLs.
- **Login monitoring:** `log_security_event` records device/browser/OS/session metadata (no invasive fingerprinting, no reliance on IP alone). A device is "recognized" only after a prior recognized login with the same device/browser/OS label and an unrevoked session. New devices and password changes create an in-app security notification for the superuser (always, ignoring preferences) and trigger the `security-alert` email. Failed logins are logged server-side and escalate after 3 attempts in 15 minutes.
- **Session revocation:** superusers can list active `auth.sessions` and revoke one or all sessions for an account from **Security**. Revocations are written to `login_events` and `activity_logs`.
- **Audit:** shared `activity_logs` feed + `login_events` security audit.
- **Secrets:** service-role key and Resend/VAPID secrets live only in Edge Functions / server-side scripts.
- **Input validation:** constraints on every table (lengths, coordinates, enums, source consistency), file type/size validation client-side and in the Storage bucket.

---

## Notification events

| Event | In-app | Email | Push |
|---|---|---|---|
| New date created | ✅ partner | ✅ | ✅ |
| Date rescheduled / cancelled | ✅ partner | ✅ | ✅ |
| Date approaching (~24h) | ✅ both | ✅ | ✅ |
| New place pinned / dream added | ✅ partner | ✅ | ✅ |
| New photos uploaded | ✅ partner | ✅ | ✅ |
| New note added | ✅ partner | ✅ | ✅ |
| New device login / password change | ✅ superuser (always) | ✅ superuser (always) | — |
| Repeated failed logins / blocked signup | ✅ superuser (always) | ✅ superuser (always) | — |

Ordinary preferences (Settings → Notifications) control email/push per category; security alerts to the superuser are exempt and always on.

---

## Testing checklist

- [ ] Uninvited email cannot sign up (API or UI); attempt appears in Security activity and alerts the superuser.
- [ ] Invited partner can accept invite, verify email, and sign in.
- [ ] A third account (if ever created out-of-band) sees no rows from Supabase REST queries (RLS).
- [ ] Pin a place on the map, upload photos, reorder/delete, add music (upload + YouTube), add a note.
- [ ] Plan a date, reschedule it, cancel it, mark it completed → appears in Memories.
- [ ] Convert a dream destination to a planned trip → info preserved, gold pin becomes pink, date created.
- [ ] Favorite/unfavorite places, dreams, and dates.
- [ ] New-device login creates an in-app security notification and an email alert to the superuser.
- [ ] Revoke a session from Security → that device is signed out.
- [ ] Enable push on iPhone Home Screen install; test a notification.
- [ ] `npm run build` completes with no TypeScript errors.
