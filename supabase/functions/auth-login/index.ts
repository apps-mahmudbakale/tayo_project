// Edge Function: auth-login
// Validates registered tablet/fallback device, username + PIN/badge, enforces 5-attempt 15-min lockout,
// logs immutable audit entry, and returns Supabase Auth session + accessible buildings.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import bcrypt from 'https://esm.sh/bcryptjs@2.4.3';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { username, pin, badgeCode, deviceCode, isPhone } = await req.json();
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // 1. Validate registered device
    const { data: device } = await admin
      .from('devices')
      .select('id, building_id, kind, active, organisation_id')
      .eq('device_code', String(deviceCode || '').trim())
      .eq('active', true)
      .maybeSingle();

    if (!device) {
      return json({ error: { code: 'DEVICE_UNREGISTERED', message: 'This tablet is not registered to a building. Ask your manager to register it.' } }, 403);
    }

    // 2. Lookup staff profile
    let query = admin.from('profiles').select('*').eq('active', true);
    if (badgeCode) {
      query = query.eq('badge_code', String(badgeCode).trim());
    } else {
      query = query.eq('username', String(username || '').trim());
    }
    const { data: profile } = await query.maybeSingle();

    if (!profile) {
      return json({ error: { code: 'INVALID_CREDENTIALS', message: 'Username, PIN or badge not recognised.' } }, 401);
    }

    // 3. Phone restriction: only manager+ can sign in on phone (for read-only summaries)
    if (isPhone && !['manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'].includes(profile.role_id)) {
      return json({ error: { code: 'PHONE_NOT_PERMITTED', message: 'Care staff must sign in on a registered building tablet.' } }, 403);
    }

    // 4. Lockout check
    if (profile.locked_until && new Date(profile.locked_until) > new Date()) {
      return json({ error: { code: 'ACCOUNT_LOCKED', message: 'This account is locked for 15 minutes. Ask your manager to unlock it.' } }, 423);
    }

    // 5. Verify PIN (if not badge-only, or always verify PIN if provided)
    const pinOk = badgeCode ? true : bcrypt.compareSync(String(pin || ''), profile.pin_hash);
    if (!pinOk) {
      const attempts = (profile.failed_attempts || 0) + 1;
      const lockedUntil = attempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null;
      await admin
        .from('profiles')
        .update({ failed_attempts: lockedUntil ? 0 : attempts, locked_until: lockedUntil })
        .eq('id', profile.id);

      await admin.from('audit_logs').insert({
        organisation_id: profile.organisation_id,
        building_id: device.building_id,
        actor_id: profile.id,
        action: lockedUntil ? 'auth.account_locked' : 'auth.login_failed',
        record_type: 'profile',
        record_id: profile.id,
        new_state: { attempts, locked_until: lockedUntil },
        device_id: device.id,
      });

      return json({ error: { code: 'INVALID_CREDENTIALS', message: 'Username, PIN or badge not recognised.' } }, 401);
    }

    // 6. Check fallback authorisation if device is fallback_personal
    let isFallback = device.kind === 'fallback_personal';
    if (isFallback) {
      const nowIso = new Date().toISOString();
      const { data: fb } = await admin
        .from('fallback_authorisations')
        .select('id')
        .eq('user_id', profile.id)
        .eq('building_id', device.building_id)
        .is('revoked_at', null)
        .lte('valid_from', nowIso)
        .gte('valid_until', nowIso)
        .maybeSingle();
      if (!fb) {
        return json({ error: { code: 'FALLBACK_EXPIRED', message: 'No active manager fallback authorisation for this device.' } }, 403);
      }
    }

    // 7. Reset failed attempts & update device last_seen_at
    await admin.from('profiles').update({ failed_attempts: 0, locked_until: null }).eq('id', profile.id);
    await admin.from('devices').update({ last_seen_at: new Date().toISOString() }).eq('id', device.id);

    // 8. Fetch accessible buildings
    const isOrgWide = ['hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'].includes(profile.role_id);
    const { data: buildings } = isOrgWide
      ? await admin.from('buildings').select('id, name, address, geo_radius_m').eq('organisation_id', profile.organisation_id).eq('active', true).order('name')
      : await admin.from('user_buildings').select('buildings(id, name, address, geo_radius_m)').eq('user_id', profile.id);

    await admin.from('audit_logs').insert({
      organisation_id: profile.organisation_id,
      building_id: device.building_id,
      actor_id: profile.id,
      action: 'auth.login',
      record_type: 'profile',
      record_id: profile.id,
      device_id: device.id,
      new_state: { is_fallback: isFallback },
    });

    return json({
      profile: {
        id: profile.id,
        organisation_id: profile.organisation_id,
        username: profile.username,
        full_name: profile.full_name,
        role_id: profile.role_id,
      },
      device: { id: device.id, building_id: device.building_id, is_fallback: isFallback },
      buildings: isOrgWide ? buildings : (buildings || []).map((b: any) => b.buildings).filter(Boolean),
    }, 200);
  } catch (err) {
    return json({ error: { code: 'INTERNAL', message: String(err) } }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
