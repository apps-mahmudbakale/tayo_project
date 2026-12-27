import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pill, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function MedicationTasksPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();

  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [outcome, setOutcome] = useState<'given' | 'refused' | 'not_given'>('given');
  const [reason, setReason] = useState('');
  const [witnessUsername, setWitnessUsername] = useState('');
  const [witnessPin, setWitnessPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  const { data: currentShift } = useQuery({
    queryKey: ['current-shift', profile?.id, selectedBuilding?.id],
    enabled: Boolean(profile?.id && selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('shifts')
        .select('id')
        .eq('user_id', profile!.id)
        .eq('building_id', selectedBuilding!.id)
        .eq('status', 'active')
        .maybeSingle();
      return data;
    },
  });

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['med-tasks', selectedBuilding?.id, today],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('medication_tasks')
        .select('*, service_users(full_name), medication_protocols(dose, route, medications(name, strength, is_controlled_drug))')
        .eq('building_id', selectedBuilding!.id)
        .or(`due_date.eq.${today},and(due_date.lt.${today},status.eq.due)`)
        .order('due_date')
        .order('planned_time');
      if (err) throw err;
      return data || [];
    },
  });

  const recordMutation = useMutation({
    mutationFn: async () => {
      if (!selectedTask) return;
      if (!currentShift) throw new Error('You must have an active shift to record medication.');
      const needsWitness = selectedTask.is_controlled || outcome !== 'given';
      if (outcome !== 'given' && !reason.trim()) {
        throw new Error('Provide a reason when medication is refused or not given.');
      }

      const { data, error: fnErr } = await supabase.functions.invoke('medication-witness', {
        body: {
          taskId: selectedTask.id,
          protocolId: selectedTask.protocol_id,
          serviceUserId: selectedTask.service_user_id,
          buildingId: selectedBuilding!.id,
          shiftId: currentShift.id,
          outcome,
          doseGiven: selectedTask.medication_protocols?.dose || 'As prescribed',
          reason: reason.trim() || null,
          requiresWitness: needsWitness,
          witnessUsername: witnessUsername.trim(),
          witnessPin: witnessPin.trim(),
        },
      });
      if (fnErr || data?.error) {
        throw new Error(data?.error?.message || fnErr?.message || 'Failed to record dose.');
      }
    },
    onSuccess: () => {
      setSelectedTask(null);
      setReason('');
      setWitnessUsername('');
      setWitnessPin('');
      qc.invalidateQueries({ queryKey: ['med-tasks'] });
    },
    onError: (err: any) => setError(err?.message || 'Could not record medication.'),
  });

  if (isLoading) return <LoadingSkeleton />;

  const nowHM = new Date().toTimeString().slice(0, 5);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Medication Tasks"
        subtitle="Overdue tasks remain visible across shifts until recorded. Controlled, refused, and not-given doses require a second-person witness."
      />

      {tasks.length === 0 ? (
        <EmptyState
          title="No medication tasks for today"
          description="Scheduled medication tasks for this building will appear here."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Service User</th>
                <th className="px-4 py-3">Medication</th>
                <th className="px-4 py-3">Planned Time</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {tasks.map((t: any) => {
                const overdue = t.status === 'due' && (t.due_date < today || t.planned_time.slice(0, 5) < nowHM);
                return (
                  <tr key={t.id}>
                    <td className="px-4 py-4 font-semibold">{t.service_users?.full_name}</td>
                    <td className="px-4 py-4">
                      <span className="font-medium">{t.medication_protocols?.medications?.name}</span>{' '}
                      <span className="text-xs text-slate-500">{t.medication_protocols?.dose}</span>
                      {t.is_controlled && (
                        <span className="ml-2 inline-block rounded bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-800">
                          CD
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 tabular-nums">{t.due_date} {t.planned_time.slice(0, 5)}</td>
                    <td className="px-4 py-4">
                      {t.status === 'due' ? (
                        <StatusBadge tone={overdue ? 'danger' : 'info'}>
                          {overdue ? 'Overdue' : 'Due'}
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone={t.status === 'given' ? 'success' : t.status === 'refused' ? 'neutral' : 'danger'}>
                          {t.status.replace('_', ' ')}
                        </StatusBadge>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {t.status === 'due' && (
                        <Button size="sm" onClick={() => { setSelectedTask(t); setError(null); }}>
                          <Pill className="h-4 w-4" /> Record
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-md space-y-4">
            <h2 className="text-xl font-bold">Record Medication</h2>
            <p className="text-sm text-slate-600">
              {selectedTask.service_users?.full_name} · {selectedTask.medication_protocols?.medications?.name} ({selectedTask.medication_protocols?.dose})
            </p>

            <div className="grid grid-cols-3 gap-2">
              {(['given', 'refused', 'not_given'] as const).map((o) => (
                <Button
                  key={o}
                  type="button"
                  variant={outcome === o ? 'primary' : 'outline'}
                  onClick={() => setOutcome(o)}
                >
                  {o.replace('_', ' ')}
                </Button>
              ))}
            </div>

            {outcome !== 'given' && (
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Mandatory reason…"
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            )}

            {(selectedTask.is_controlled || outcome !== 'given') && (
              <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <ShieldCheck className="h-4 w-4" /> Second-Person Witness Verification Required
                </p>
                <input
                  type="text"
                  value={witnessUsername}
                  onChange={(e) => setWitnessUsername(e.target.value)}
                  placeholder="Witness username"
                  className="min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  value={witnessPin}
                  onChange={(e) => setWitnessPin(e.target.value)}
                  placeholder="Witness PIN"
                  className="min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm"
                />
              </div>
            )}

            {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setSelectedTask(null)}>
                Cancel
              </Button>
              <Button className="flex-1" onClick={() => recordMutation.mutate()} disabled={recordMutation.isPending}>
                Confirm & Save
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
