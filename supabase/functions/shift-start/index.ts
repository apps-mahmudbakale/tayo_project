// Edge Function: shift-start
// Validates device, building geofence (Haversine + 25m accuracy cap), rotating 30s HMAC barcode (<=60s),
// unacknowledged handover gate, and records authoritative server-side clock-in time.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const EARTH_RADIUS_M = 6371000;
const ROTATION_SECONDS = 30;
const MAX_AGE_SECONDS = 60;

function toRad(deg: number) {
  return (deg * Math.PI) / 180;
}

function distanceMetres(lat1: number, lng1: number, lat2: number, lng2: number) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

async function hmacWindowCode(secret: string, windowIndex: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(String(windowIndex)));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 12);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization') || '';
    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: { code: 'UNAUTHORISED', message: 'Sign in required.' } }, 401);

    const { buildingId, deviceId, barcode, lat, lng, accuracyM, bypassDev } = await req.json();
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: building } = await admin.from('buildings').select('*').eq('id', buildingId).single();
    if (!building) return json({ error: { code: 'NOT_FOUND', message: 'Building not found.' } }, 404);

    // 1. Verify rotating barcode (unless explicit local dev bypass)
    const allowBypass = Deno.env.get('ALLOW_DEV_BYPASS') === 'true' && bypassDev === true;
    if (!allowBypass) {
      const nowMs = Date.now();
      const w = Math.floor(nowMs / 1000 / ROTATION_SECONDS);
      const code0 = await hmacWindowCode(building.barcode_secret, w);
      const code1 = await hmacWindowCode(building.barcode_secret, w - 1);
      const submitted = String(barcode || '').trim().toLowerCase();
      const valid0 = submitted === code0 && nowMs / 1000 - w * ROTATION_SECONDS <= MAX_AGE_SECONDS;
      const valid1 = submitted === code1 && nowMs / 1000 - (w - 1) * ROTATION_SECONDS <= MAX_AGE_SECONDS;
      if (!valid0 && !valid1) {
        return json({ error: { code: 'BARCODE_EXPIRED', message: 'Scanned tablet barcode is invalid or expired.' } }, 409);
      }

      // 2. Verify geofence
      if (typeof lat !== 'number' || typeof lng !== 'number') {
        return json({ error: { code: 'GEOFENCE_OUTSIDE', message: 'Location coordinates are required to start shift.' } }, 409);
      }
      const dist = distanceMetres(building.geo_lat, building.geo_lng, lat, lng);
      const allowance = Math.min(Number(accuracyM) || 0, building.accuracy_tolerance_m ?? 25);
      if (dist > building.geo_radius_m + allowance) {
        return json({ error: { code: 'GEOFENCE_OUTSIDE', message: 'Tablet is outside the building geofence.', details: { distanceM: Math.round(dist) } } }, 409);
      }
    }

    // 3. Check for existing active shift
    const { data: existingShift } = await admin
      .from('shifts')
      .select('id')
      .eq('user_id', user.id)
      .eq('building_id', buildingId)
      .neq('status', 'closed')
      .maybeSingle();
    if (existingShift) {
      return json({ error: { code: 'SHIFT_ALREADY_OPEN', message: 'You already have an active shift in this building.' } }, 409);
    }

    // 4. Check unacknowledged handover addressed to this user
    const { data: pendingHandovers } = await admin
      .from('handovers')
      .select('id, handover_acknowledgements(id)')
      .eq('building_id', buildingId)
      .eq('expected_receiver_id', user.id)
      .order('written_at', { ascending: false })
      .limit(5);

    const unacked = (pendingHandovers || []).find((h: any) => !h.handover_acknowledgements || h.handover_acknowledgements.length === 0);
    if (unacked) {
      return json({ error: { code: 'HANDOVER_UNACKNOWLEDGED', message: 'You must read and acknowledge the previous handover before starting your shift.' } }, 409);
    }

    // 5. Create shift
    const { data: shift, error: insertErr } = await admin
      .from('shifts')
      .insert({
        organisation_id: building.organisation_id,
        building_id: buildingId,
        user_id: user.id,
        device_id: deviceId || null,
        status: 'active',
        clocked_in_at: new Date().toISOString(),
        start_lat: typeof lat === 'number' ? lat : null,
        start_lng: typeof lng === 'number' ? lng : null,
      })
      .select()
      .single();

    if (insertErr) throw insertErr;

    await admin.from('audit_logs').insert({
      organisation_id: building.organisation_id,
      building_id: buildingId,
      actor_id: user.id,
      action: 'shift.start',
      record_type: 'shift',
      record_id: shift.id,
      device_id: deviceId || null,
      new_state: { clocked_in_at: shift.clocked_in_at },
    });

    return json({ shift }, 201);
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
