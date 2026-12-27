import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function TemperatureLogsPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();

  const [unitId, setUnitId] = useState('');
  const [readingC, setReadingC] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: units = [] } = useQuery({
    queryKey: ['temp-units', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase.from('temperature_units').select('*').eq('building_id', selectedBuilding!.id).eq('active', true);
      return data || [];
    },
  });

  const activeUnit = units.find((u: any) => u.id === unitId) || units[0];

  const { data: readings = [], isLoading } = useQuery({
    queryKey: ['temp-readings', activeUnit?.id],
    enabled: Boolean(activeUnit?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('temperature_readings')
        .select('*, profiles:recorded_by(full_name)')
        .eq('unit_id', activeUnit.id)
        .order('recorded_at', { ascending: false })
        .limit(30);
      return data || [];
    },
  });

  const recordTemp = useMutation({
    mutationFn: async () => {
      setError(null);
      if (!activeUnit) return;
      const val = Number(readingC);
      const outOfRange = val < Number(activeUnit.min_temp_c) || val > Number(activeUnit.max_temp_c);
      if (outOfRange && !actionTaken.trim()) {
        throw new Error('Reading is outside safe range. You must record the action taken.');
      }
      const { error: err } = await supabase.from('temperature_readings').insert({
        unit_id: activeUnit.id,
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        reading_c: val,
        out_of_range: outOfRange,
        action_taken: actionTaken.trim() || null,
        recorded_by: profile!.id,
      });
      if (err) throw err;
    },
    onSuccess: () => {
      setReadingC('');
      setActionTaken('');
      qc.invalidateQueries({ queryKey: ['temp-readings'] });
    },
    onError: (err: any) => setError(err?.message),
  });

  if (isLoading) return <LoadingSkeleton />;

  const chartData = [...readings].reverse().map((r: any) => ({
    time: new Date(r.recorded_at).toLocaleDateString('en-GB'),
    temp: Number(r.reading_c),
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="Fridge & Freezer Temperature Logs" subtitle={`Configured safe ranges and alerts for ${selectedBuilding?.name}`} />

      {units.length === 0 ? (
        <EmptyState title="No temperature units configured" description="Ask an administrator to configure fridges and freezers for this building." />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <label className="mb-1 block text-sm font-semibold">Select Unit</label>
              <select value={activeUnit?.id || ''} onChange={(e) => setUnitId(e.target.value)} className="mb-4 min-h-[48px] w-full rounded-xl border border-slate-300 px-3">
                {units.map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.name} (Safe: {u.min_temp_c}°C to {u.max_temp_c}°C)
                  </option>
                ))}
              </select>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  recordTemp.mutate();
                }}
                className="space-y-3"
              >
                <input type="number" step="0.1" required value={readingC} onChange={(e) => setReadingC(e.target.value)} placeholder="Temperature (°C)" className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3" />
                <input type="text" value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} placeholder="Action taken (required if out of range)" className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3" />
                {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
                <Button type="submit" disabled={recordTemp.isPending}>Record Reading</Button>
              </form>
            </Card>

            <Card>
              <h2 className="mb-3 text-base font-bold">Recent Trend</h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <XAxis dataKey="time" fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip />
                    <Line type="monotone" dataKey="temp" stroke="#0F766E" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Reading</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action Taken</th>
                  <th className="px-4 py-3">Recorded By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {readings.map((r: any) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">{new Date(r.recorded_at).toLocaleString('en-GB')}</td>
                    <td className="px-4 py-3 font-bold tabular-nums">{r.reading_c}°C</td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={r.out_of_range ? 'danger' : 'success'}>
                        {r.out_of_range ? 'Out of Range' : 'Safe'}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3">{r.action_taken || '—'}</td>
                    <td className="px-4 py-3">{r.profiles?.full_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
