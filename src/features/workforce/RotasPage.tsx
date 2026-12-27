import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function RotasPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const canManage = ['team_lead', 'manager', 'hr', 'deputy_hr', 'head_of_operations', 'admin'].includes(profile?.role_id || '');

  const [userId, setUserId] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [shiftType, setShiftType] = useState('day');

  const { data: rotas = [], isLoading } = useQuery({
    queryKey: ['rotas', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('rota_assignments')
        .select('*, profiles:user_id(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('starts_at');
      return data || [];
    },
  });

  const { data: buildingStaff = [] } = useQuery({
    queryKey: ['rota-staff', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id && canManage),
    queryFn: async () => {
      const { data } = await supabase
        .from('user_buildings')
        .select('profiles(id, full_name)')
        .eq('building_id', selectedBuilding!.id);
      return (data || []).map((r: any) => r.profiles).filter(Boolean);
    },
  });

  const addRota = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('rota_assignments').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        user_id: userId,
        starts_at: new Date(startsAt).toISOString(),
        ends_at: new Date(endsAt).toISOString(),
        shift_type: shiftType,
        created_by: profile!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setStartsAt('');
      setEndsAt('');
      qc.invalidateQueries({ queryKey: ['rotas'] });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Rotas" subtitle={`Scheduled shifts for ${selectedBuilding?.name}`} />

      {canManage && (
        <Card>
          <h2 className="mb-3 text-base font-bold">Add Rota Assignment</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addRota.mutate();
            }}
            className="grid gap-3 sm:grid-cols-4"
          >
            <select value={userId} onChange={(e) => setUserId(e.target.value)} required className="min-h-[48px] rounded-xl border border-slate-300 px-3">
              <option value="">Staff member…</option>
              {buildingStaff.map((s: any) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
            <input type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
            <input type="datetime-local" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
            <select value={shiftType} onChange={(e) => setShiftType(e.target.value)} className="min-h-[48px] rounded-xl border border-slate-300 px-3">
              <option value="day">Day</option>
              <option value="night">Night</option>
              <option value="long_day">Long Day</option>
            </select>
            <div className="sm:col-span-4">
              <Button type="submit" disabled={addRota.isPending}>Assign Shift</Button>
            </div>
          </form>
        </Card>
      )}

      {rotas.length === 0 ? (
        <EmptyState title="No rostered shifts" description="Upcoming rota assignments will appear here." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Starts</th>
                <th className="px-4 py-3">Ends</th>
                <th className="px-4 py-3">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rotas.map((r: any) => (
                <tr key={r.id}>
                  <td className="px-4 py-4 font-semibold">{r.profiles?.full_name}</td>
                  <td className="px-4 py-4">{new Date(r.starts_at).toLocaleString('en-GB')}</td>
                  <td className="px-4 py-4">{new Date(r.ends_at).toLocaleString('en-GB')}</td>
                  <td className="px-4 py-4"><StatusBadge tone="info">{r.shift_type}</StatusBadge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
