#!/usr/bin/env node
/**
 * Tryst — trusted server-side bootstrap script.
 *
 * Uses the Supabase SERVICE ROLE key (never ship this in frontend code) to:
 *   1. Create/confirm the superuser account (iamprogod17@gmail.com by default).
 *   2. Ensure the superuser profile, couple, and role are bootstrapped.
 *   3. Optionally create the partner account from a pending invite.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   SUPERUSER_EMAIL=iamprogod17@gmail.com SUPERUSER_PASSWORD='...' \
 *   PARTNER_EMAIL=partner@example.com PARTNER_PASSWORD='...' \
 *   node scripts/bootstrap-users.mjs
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const superEmail = (process.env.SUPERUSER_EMAIL || 'iamprogod17@gmail.com').toLowerCase();
const superPassword = process.env.SUPERUSER_PASSWORD;
const partnerEmail = process.env.PARTNER_EMAIL?.toLowerCase();
const partnerPassword = process.env.PARTNER_PASSWORD;

if (!url || !serviceKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUserByEmail(email) {
  let page = 1;
  while (page <= 20) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u) => (u.email || '').toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 200) return null;
    page += 1;
  }
  return null;
}

async function ensureSuperuser() {
  let user = await findUserByEmail(superEmail);
  if (!user) {
    if (!superPassword) {
      console.error(`No account exists for ${superEmail}. Set SUPERUSER_PASSWORD to create it.`);
      process.exit(1);
    }
    const { data, error } = await admin.auth.admin.createUser({
      email: superEmail,
      password: superPassword,
      email_confirm: true,
      user_metadata: { app: 'tryst', display_name: process.env.SUPERUSER_NAME || 'Essak' }
    });
    if (error) throw error;
    user = data.user;
    console.log(`Created superuser auth account: ${superEmail}`);
  } else {
    console.log(`Superuser auth account already exists: ${superEmail}`);
    if (superPassword) {
      await admin.auth.admin.updateUserById(user.id, {
        password: superPassword,
        email_confirm: true,
        user_metadata: { ...user.user_metadata, app: 'tryst' }
      });
      console.log('Updated superuser password / confirmed email.');
    }
  }

  const { error: bootError } = await admin.rpc('bootstrap_superuser');
  if (bootError) {
    console.warn('bootstrap_superuser RPC failed (run migration 0002/0005 first):', bootError.message);
  } else {
    console.log('Superuser role, profile, couple, and membership are bootstrapped.');
  }

  const { data: membership } = await admin
    .from('couple_members')
    .select('couple_id')
    .eq('user_id', user.id)
    .maybeSingle();
  return { user, coupleId: membership?.couple_id };
}

async function ensurePartner(coupleId, invitedBy) {
  if (!partnerEmail) return;
  const existing = await findUserByEmail(partnerEmail);
  if (existing) {
    console.log(`Partner auth account already exists: ${partnerEmail}`);
    return;
  }
  if (!partnerPassword) {
    console.warn('PARTNER_EMAIL is set but PARTNER_PASSWORD is missing; skipping partner creation.');
    return;
  }

  // Create a pending invite so the database trigger accepts and links the partner.
  const { error: inviteError } = await admin.from('invites').insert({
    couple_id: coupleId,
    email: partnerEmail,
    invited_by: invitedBy,
    status: 'pending'
  });
  if (inviteError) throw inviteError;

  const { error } = await admin.auth.admin.createUser({
    email: partnerEmail,
    password: partnerPassword,
    email_confirm: true,
    user_metadata: { app: 'tryst', display_name: process.env.PARTNER_NAME || 'Ashnairah' }
  });
  if (error) throw error;
  console.log(`Created partner account and linked to couple: ${partnerEmail}`);
}

try {
  const { user, coupleId } = await ensureSuperuser();
  if (!coupleId) {
    console.error('Superuser has no couple membership. Check that migrations ran and bootstrap_superuser succeeded.');
    process.exit(1);
  }
  await ensurePartner(coupleId, user.id);
  console.log('Done. You can now sign in at your Tryst deployment.');
} catch (err) {
  console.error('Bootstrap failed:', err.message || err);
  process.exit(1);
}
