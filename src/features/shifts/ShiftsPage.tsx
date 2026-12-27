import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { canPerform } from '@/lib/permissions';
import { Button, Card, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function ShiftsPage() {
  const { profile, selectedBuilding, deviceId } = useAuth();
  const qc = useQueryClient();

  const [barcode, setBarcode] = useState('');
  const [checkValues, setCheckValues] = useState<Record<string, { value: string; notes: string }>>({});
  const [handoverBody, setHandoverBody] = useState('');
  const [receiverId, setReceiverId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const canOverride = profile ? canPerform(profile.role_id, 'shifts.override') : false;

  const { data: currentShift, isLoading } = useQuery({
    queryKey: ['current-shift-detail', profile?.id, selectedBuilding?.id],
    enabled: Boolean(profile?.id && selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('shifts')
        .select('*, shift_checks(*), handovers(*)')
        .eq('user_id', profile!.id)
        .eq('building_id', selectedBuilding!.id)
        .neq('status', 'closed')
        .maybeSingle();
      return data;
    },
  });

  const { data: templates = [] } = useQuery({
    queryKey: ['check-templates', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('check_templates')
        .select('*')
        .eq('building_id', selectedBuilding!.id)
        .eq('active', true)
        .order('sort_order');
      return data || [];
    },
  });

  const { data: colleagues = [] } = useQuery({
    queryKey: ['building-colleagues', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('user_buildings')
        .select('profiles(id, full_name, role_id)')
        .eq('building_id', selectedBuilding!.id);
      return (data || [])
        .map((r: any) => r.profiles)
        .filter((p: any) => p && p.id !== profile?.id);
    },
  });

  const { data: recentShifts = [] } = useQuery({
    queryKey: ['recent-shifts', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('shifts')
        .select('*, profiles:user_id(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('clocked_in_at', { ascending: false })
        .limit(20);
      return data || [];
    },
  });

  function getCoords(): Promise<{ lat?: number; lng?: number; accuracyM?: number }> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve({});
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: pos.coords.accuracy }),
        () => resolve({}),
        { enableHighAccuracy: true, timeout: 5000 },
      );
    });
  }

  const startShiftMutation = useMutation({
    mutationFn: async () => {
      setError(null);
      const coords = await getCoords();
      const { data, error: fnErr } = await supabase.functions.invoke('shift-start', {
        body: {
          buildingId: selectedBuilding!.id,
          deviceId,
          barcode: barcode.trim(),
          ...coords,
          bypassDev: import.meta.env.VITE_DEV_BYPASS_BARCODE === 'true',
        },
      });
      if (fnErr || data?.error) {
        throw new Error(data?.error?.message || fnErr?.message || 'Could not start shift.');
      }
    },
    onSuccess: () => {
      setBarcode('');
      qc.invalidateQueries({ queryKey: ['current-shift'] });
      qc.invalidateQueries({ queryKey: ['current-shift-detail'] });
      qc.invalidateQueries({ queryKey: ['recent-shifts'] });
    },
    onError: (err: any) => setError(err?.message || 'Could not start shift.'),
  });

  const beginEndShift = useMutation({
    mutationFn: async () => {
      const { error: err } = await supabase
        .from('shifts')
        .update({ status: 'checks_pending' })
        .eq('id', currentShift.id);
      if (err) throw err;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['current-shift-detail'] }),
  });

  const submitChecksMutation = useMutation({
    mutationFn: async () => {
      setError(null);
      for (const tpl of templates) {
        const entry = checkValues[tpl.id];
        if (tpl.requires_numeric_value && (!entry || entry.value === '')) {
          throw new Error(`Enter a value for ${tpl.label}`);
        }
        const { error: err } = await supabase.from('shift_checks').insert({
          shift_id: currentShift.id,
          template_id: tpl.id,
          check_type: tpl.check_type,
          label: tpl.label,
          recorded_value: tpl.requires_numeric_value ? Number(entry.value) : 1,
          passed: true,
          notes: entry?.notes?.trim() || null,
          recorded_by: profile!.id,
        });
        if (err) throw err;
      }
      await supabase.from('shifts').update({ status: 'handover_pending' }).eq('id', currentShift.id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['current-shift-detail'] }),
    onError: (err: any) => setError(err?.message || 'Failed to save checks.'),
  });

  const overrideMutation = useMutation({
    mutationFn: async () => {
      if (!overrideReason.trim()) throw new Error('A reason is required for an emergency override.');
      const { error: err } = await supabase.from('overrides').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        shift_id: currentShift.id,
        manager_id: profile!.id,
        reason: overrideReason.trim(),
      });
      if (err) throw err;
      await supabase
        .from('shifts')
        .update({ status: 'handover_pending', override_by: profile!.id, override_reason: overrideReason.trim() })
        .eq('id', currentShift.id);
    },
    onSuccess: () => {
      setOverrideReason('');
      qc.invalidateQueries({ queryKey: ['current-shift-detail'] });
    },
    onError: (err: any) => setError(err?.message),
  });

  const submitHandoverAndClose = useMutation({
    mutationFn: async () => {
      setError(null);
      if (!handoverBody.trim()) throw new Error('Handover notes cannot be empty.');
      const { error: hoErr } = await supabase.from('handovers').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        shift_id: currentShift.id,
        body: handoverBody.trim(),
        written_by: profile!.id,
        expected_receiver_id: receiverId || null,
      });
      if (hoErr) throw hoErr;

      const coords = await getCoords();
      const { data, error: fnErr } = await supabase.functions.invoke('shift-close', {
        body: { shiftId: currentShift.id, ...coords },
      });
      if (fnErr || data?.error) {
        throw new Error(data?.error?.message || fnErr?.message || 'Failed to close shift.');
      }
    },
    onSuccess: () => {
      setHandoverBody('');
      qc.invalidateQueries({ queryKey: ['current-shift'] });
      qc.invalidateQueries({ queryKey: ['current-shift-detail'] });
      qc.invalidateQueries({ queryKey: ['recent-shifts'] });
    },
    onError: (err: any) => setError(err?.message),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shift Management"
        subtitle={`Lifecycle: Active → Checks Pending → Handover Pending → Closed (${selectedBuilding?.name})`}
      />

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-800">
          {error}
        </div>
      )}

      {!currentShift ? (
        <Card className="max-w-xl">
          <h2 className="mb-2 flex items-center gap-2 text-lg font-bold">
            <Clock className="h-5 w-5 text-teal-700" /> Start Shift
          </h2>
          <p className="mb-4 text-sm text-slate-600">
            Scan or enter the rotating tablet barcode. Your location and pending handovers will be verified server-side.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              startShiftMutation.mutate();
            }}
            className="space-y-4"
          >
            <input
              type="text"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Enter rotating tablet code…"
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
            />
            <Button type="submit" size="lg" className="w-full" disabled={startShiftMutation.isPending}>
              {startShiftMutation.isPending ? 'Verifying presence…' : 'Start Shift'}
            </Button>
          </form>
        </Card>
      ) : (
        <Card className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold">Current Shift</h2>
              <p className="text-sm text-slate-600">
                Clocked in at {new Date(currentShift.clocked_in_at).toLocaleString('en-GB')}
              </p>
            </div>
            <StatusBadge tone={currentShift.status === 'active' ? 'success' : 'warning'}>
              {currentShift.status.replace('_', ' ')}
            </StatusBadge>
          </div>

          {currentShift.status === 'active' && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-700">Ready to finish your shift? Begin mandatory end-of-shift checks.</p>
              <Button onClick={() => beginEndShift.mutate()}>Begin Shift Closure</Button>
            </div>
          )}

          {currentShift.status === 'checks_pending' && (
            <div className="space-y-4">
              <h3 className="flex items-center gap-2 text-base font-bold">
                <CheckCircle2 className="h-5 w-5 text-teal-700" /> Step 1: Mandatory End-of-Shift Checks
              </h3>
              {templates.map((tpl: any) => (
                <div key={tpl.id} className="rounded-xl border border-slate-200 p-3">
                  <label className="block text-sm font-semibold text-slate-800">{tpl.label}</label>
                  {tpl.requires_numeric_value ? (
                    <input
                      type="number"
                      step="0.01"
                      value={checkValues[tpl.id]?.value || ''}
                      onChange={(e) =>
                        setCheckValues((prev) => ({
                          ...prev,
                          [tpl.id]: { value: e.target.value, notes: prev[tpl.id]?.notes || '' },
                        }))
                      }
                      className="mt-2 min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
                      placeholder="Enter counted amount…"
                    />
                  ) : (
                    <p className="mt-1 text-xs text-slate-600">Confirmed upon submission.</p>
                  )}
                </div>
              ))}
              <Button onClick={() => submitChecksMutation.mutate()} disabled={submitChecksMutation.isPending}>
                Save Checks & Proceed to Handover
              </Button>

              {canOverride && (
                <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-amber-900">
                    <ShieldAlert className="h-4 w-4" /> Manager Emergency Override
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Mandatory override reason…"
                      className="min-h-[44px] flex-1 rounded-xl border border-amber-300 bg-white px-3 text-sm"
                    />
                    <Button variant="danger" size="sm" onClick={() => overrideMutation.mutate()}>
                      Override Checks
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {currentShift.status === 'handover_pending' && (
            <div className="space-y-4">
              <h3 className="flex items-center gap-2 text-base font-bold">
                <AlertTriangle className="h-5 w-5 text-amber-700" /> Step 2: Structured Handover & Close Shift
              </h3>
              <div>
                <label className="mb-1 block text-sm font-semibold">Incoming Staff Recipient (from Rota / Building)</label>
                <select
                  value={receiverId}
                  onChange={(e) => setReceiverId(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
                >
                  <option value="">Select incoming colleague…</option>
                  {colleagues.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold">Handover Notes *</label>
                <textarea
                  rows={4}
                  value={handoverBody}
                  onChange={(e) => setHandoverBody(e.target.value)}
                  placeholder="Summarise resident updates, incidents, medication events, appointments, and risks…"
                  className="w-full rounded-xl border border-slate-300 p-3"
                />
              </div>
              <Button onClick={() => submitHandoverAndClose.mutate()} disabled={submitHandoverAndClose.isPending}>
                Submit Handover & Close Shift
              </Button>
            </div>
          )}
        </Card>
      )}

      <Card className="overflow-x-auto p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-bold">Recent Shifts</h2>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Staff</th>
              <th className="px-4 py-3">Clocked In</th>
              <th className="px-4 py-3">Clocked Out</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {recentShifts.map((s: any) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-semibold">{s.profiles?.full_name}</td>
                <td className="px-4 py-3">{new Date(s.clocked_in_at).toLocaleString('en-GB')}</td>
                <td className="px-4 py-3">{s.clocked_out_at ? new Date(s.clocked_out_at).toLocaleString('en-GB') : '—'}</td>
                <td className="px-4 py-3">
                  <StatusBadge tone={s.status === 'closed' ? 'neutral' : 'success'}>{s.status}</StatusBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
