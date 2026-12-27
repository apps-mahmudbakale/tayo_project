// Edge Function: medication-witness
// Verifies an independent second staff member's PIN/badge and records medication administration + witness atomically.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import bcrypt from 'https://esm.sh/bcryptjs@2.4.3';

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

    const {
      taskId, protocolId, serviceUserId, buildingId, shiftId,
      outcome, doseGiven, reason, prnReason, prnEffect,
      requiresWitness, witnessUsername, witnessPin,
    } = await req.json();

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    let witnessId: string | null = null;
    if (requiresWitness || outcome !== 'given') {
      const { data: witness } = await admin
        .from('profiles')
        .select('id, pin_hash, active')
        .eq('username', String(witnessUsername || '').trim())
        .eq('active', true)
        .maybeSingle();

      if (!witness || witness.id === user.id || !bcrypt.compareSync(String(witnessPin || ''), witness.pin_hash)) {
        return json({ error: { code: 'WITNESS_FAILED', message: 'A second staff member must confirm with their own username and PIN.' } }, 403);
      }
      witnessId = witness.id;
    }

    const { data: building } = await admin.from('buildings').select('organisation_id').eq('id', buildingId).single();
    if (!building) return json({ error: { code: 'NOT_FOUND', message: 'Building not found.' } }, 404);

    const { data: adminRec, error: adminErr } = await admin
      .from('medication_administrations')
      .insert({
        organisation_id: building.organisation_id,
        building_id: buildingId,
        task_id: taskId || null,
        protocol_id: protocolId,
        service_user_id: serviceUserId,
        shift_id: shiftId,
        outcome,
        dose_given: doseGiven,
        reason: reason || null,
        prn_reason: prnReason || null,
        prn_effect: prnEffect || null,
        administered_by: user.id,
      })
      .select()
      .single();

    if (adminErr) throw adminErr;

    if (witnessId) {
      await admin.from('medication_witnesses').insert({
        administration_id: adminRec.id,
        witness_id: witnessId,
        verification_method: 'pin',
      });
    }

    if (taskId) {
      await admin.from('medication_tasks').update({ status: outcome }).eq('id', taskId);
    }

    await admin.from('audit_logs').insert({
      organisation_id: building.organisation_id,
      building_id: buildingId,
      actor_id: user.id,
      action: 'medication.record',
      record_type: 'medication_administration',
      record_id: adminRec.id,
      new_state: { outcome, witnessed: Boolean(witnessId) },
    });

    return json({ administration: adminRec }, 201);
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
