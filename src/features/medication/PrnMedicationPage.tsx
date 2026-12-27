import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function PrnMedicationPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();

  const [protocolId, setProtocolId] = useState('');
  const [prnReason, setPrnReason] = useState('');
  const [doseGiven, setDoseGiven] = useState('');
  const [prnEffect, setPrnEffect] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: protocols = [] } = useQuery({
    queryKey: ['prn-protocols', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('medication_protocols')
        .select('*, service_users(id, full_name), medications(name, strength, is_controlled_drug)')
        .eq('building_id', selectedBuilding!.id)
        .eq('schedule_type', 'prn')
        .eq('active', true);
      return data || [];
    },
  });

  const { data: history = [], isLoading } = useQuery({
    queryKey: ['prn-history', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('medication_administrations')
        .select('*, service_users(full_name), medication_protocols(medications(name)), profiles:administered_by(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .not('prn_reason', 'is', null)
        .order('administered_at', { ascending: false })
        .limit(30);
      return data || [];
    },
  });

  const recordPrn = useMutation({
    mutationFn: async () => {
      setError(null);
      const proto = protocols.find((p: any) => p.id === protocolId);
      if (!proto) throw new Error('Select a PRN protocol.');

      // Enforce prescriber protocol 24h limit
      if (proto.max_dose_24h) {
        const since = new Date(Date.now() - 24 * 3600000).toISOString();
        const { count } = await supabase
          .from('medication_administrations')
          .select('id', { count: 'exact', head: true })
          .eq('protocol_id', proto.id)
          .gte('administered_at', since);

        if ((count || 0) >= Number(proto.max_dose_24h)) {
          throw new Error('This would exceed the 24-hour limit in the prescriber protocol. Speak to the team lead before giving more.');
        }
      }

      const { data: shift } = await supabase
        .from('shifts')
        .select('id')
        .eq('user_id', profile!.id)
        .eq('building_id', selectedBuilding!.id)
        .eq('status', 'active')
        .maybeSingle();
      if (!shift) throw new Error('You must have an active shift to administer PRN medication.');

      const { error: err } = await supabase.from('medication_administrations').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        protocol_id: proto.id,
        service_user_id: proto.service_user_id,
        shift_id: shift.id,
        outcome: 'given',
        dose_given: doseGiven.trim() || proto.dose,
        prn_reason: prnReason.trim(),
        prn_effect: prnEffect.trim() || null,
        administered_by: profile!.id,
      });
      if (err) throw err;
    },
    onSuccess: () => {
      setPrnReason('');
      setDoseGiven('');
      setPrnEffect('');
      qc.invalidateQueries({ queryKey: ['prn-history'] });
    },
    onError: (err: any) => setError(err?.message),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="PRN (As-Needed) Medication"
        subtitle="Dosing limits are sourced strictly from prescriber protocols."
      />

      <Card>
        <h2 className="mb-3 text-base font-bold">Record PRN Administration</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            recordPrn.mutate();
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <select
            value={protocolId}
            onChange={(e) => setProtocolId(e.target.value)}
            required
            className="min-h-[48px] rounded-xl border border-slate-300 px-3 sm:col-span-2"
          >
            <option value="">Select service user & PRN protocol…</option>
            {protocols.map((p: any) => (
              <option key={p.id} value={p.id}>
                {p.service_users?.full_name} — {p.medications?.name} ({p.dose}, max {p.max_dose_24h || 'protocol'} / 24h)
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={prnReason}
            onChange={(e) => setPrnReason(e.target.value)}
            placeholder="Reason for PRN dose…"
            className="min-h-[48px] rounded-xl border border-slate-300 px-3"
          />
          <input
            type="text"
            required
            value={doseGiven}
            onChange={(e) => setDoseGiven(e.target.value)}
            placeholder="Dose given (e.g. 500mg)"
            className="min-h-[48px] rounded-xl border border-slate-300 px-3"
          />
          <input
            type="text"
            value={prnEffect}
            onChange={(e) => setPrnEffect(e.target.value)}
            placeholder="Effect observed afterwards (optional)"
            className="min-h-[48px] rounded-xl border border-slate-300 px-3 sm:col-span-2"
          />
          {error && <p role="alert" className="text-sm font-semibold text-red-700 sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={recordPrn.isPending}>Save PRN Record</Button>
          </div>
        </form>
      </Card>

      {history.length === 0 ? (
        <EmptyState title="No PRN records yet" description="PRN administrations will appear here." />
      ) : (
        <div className="space-y-3">
          {history.map((h: any) => (
            <Card key={h.id}>
              <div className="flex justify-between">
                <span className="font-bold">{h.service_users?.full_name} · {h.medication_protocols?.medications?.name}</span>
                <StatusBadge tone="success">{h.dose_given}</StatusBadge>
              </div>
              <p className="mt-1 text-sm text-slate-700">Reason: {h.prn_reason}</p>
              {h.prn_effect && <p className="text-sm text-slate-600">Effect: {h.prn_effect}</p>}
              <p className="mt-1 text-xs text-slate-500">
                {new Date(h.administered_at).toLocaleString('en-GB')} by {h.profiles?.full_name}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
