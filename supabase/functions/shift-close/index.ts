// Edge Function: shift-close
// Validates mandatory end-of-shift checks (or manager emergency override with reason),
// validates structured handover, records server clock-out & GPS, and auto-generates timesheet.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

    const { shiftId, lat, lng } = await req.json();
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: shift } = await admin.from('shifts').select('*').eq('id', shiftId).single();
    if (!shift) return json({ error: { code: 'NOT_FOUND', message: 'Shift not found.' } }, 404);
    if (shift.status === 'closed') return json({ error: { code: 'ALREADY_CLOSED', message: 'Shift is already closed.' } }, 409);

    // Check mandatory templates vs recorded checks
    const { data: templates } = await admin
      .from('check_templates')
      .select('check_type')
      .eq('building_id', shift.building_id)
      .eq('mandatory', true)
      .eq('active', true);

    const { data: checks } = await admin.from('shift_checks').select('check_type').eq('shift_id', shiftId);
    const { data: override } = await admin.from('overrides').select('*').eq('shift_id', shiftId).maybeSingle();

    const doneTypes = new Set((checks || []).map((c: any) => c.check_type));
    const missing = (templates || []).map((t: any) => t.check_type).filter((t: string) => !doneTypes.has(t));

    if (missing.length > 0 && !override) {
      return json({ error: { code: 'CHECKS_INCOMPLETE', message: 'Complete all mandatory end-of-shift checks first.', details: { missing } } }, 409);
    }

    const { data: handover } = await admin.from('handovers').select('id').eq('shift_id', shiftId).maybeSingle();
    if (!handover) {
      return json({ error: { code: 'HANDOVER_REQUIRED', message: 'A handover must be submitted before closing the shift.' } }, 409);
    }

    const clockedOutAt = new Date();
    const clockedInAt = new Date(shift.clocked_in_at);
    const workedMinutes = Math.max(0, Math.round((clockedOutAt.getTime() - clockedInAt.getTime()) / 60000));

    const { data: closedShift, error: closeErr } = await admin
      .from('shifts')
      .update({
        status: 'closed',
        clocked_out_at: clockedOutAt.toISOString(),
        end_lat: typeof lat === 'number' ? lat : null,
        end_lng: typeof lng === 'number' ? lng : null,
        closed_by: user.id,
      })
      .eq('id', shiftId)
      .select()
      .single();

    if (closeErr) throw closeErr;

    const flagged = Boolean(override || shift.is_fallback_device);
    const flagReason = override ? `Override: ${override.reason}` : shift.is_fallback_device ? 'Fallback personal device used' : null;

    const { data: timesheet, error: tsErr } = await admin
      .from('timesheets')
      .insert({
        organisation_id: shift.organisation_id,
        building_id: shift.building_id,
        shift_id: shift.id,
        user_id: shift.user_id,
        clocked_in_at: shift.clocked_in_at,
        clocked_out_at: clockedOutAt.toISOString(),
        worked_minutes: workedMinutes,
        flagged,
        flag_reason: flagReason,
      })
      .select()
      .single();

    if (tsErr) throw tsErr;

    await admin.from('audit_logs').insert({
      organisation_id: shift.organisation_id,
      building_id: shift.building_id,
      actor_id: user.id,
      action: 'shift.close',
      record_type: 'shift',
      record_id: shift.id,
      new_state: { worked_minutes: workedMinutes, flagged },
    });

    return json({ shift: closedShift, timesheet }, 200);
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
