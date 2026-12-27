import {  useMemo, useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function IncidentsPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();

  const [incidentType, setIncidentType] = useState('');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('low');
  const [locationInBuilding, setLocationInBuilding] = useState('');
  const [description, setDescription] = useState('');
  const [isSafeguarding, setIsSafeguarding] = useState(false);

  const { data: incidents = [], isLoading } = useQuery({
    queryKey: ['incidents', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('incidents')
        .select('*, service_users(full_name), profiles:reported_by(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('occurred_at', { ascending: false })
        .limit(100);
      return data || [];
    },
  });

  const addIncident = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('incidents').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        incident_type: incidentType.trim(),
        severity,
        location_in_building: locationInBuilding.trim(),
        description: description.trim(),
        is_safeguarding: isSafeguarding,
        status: ['high', 'critical'].includes(severity) ? 'escalated' : 'open',
        reported_by: profile!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setIncidentType('');
      setLocationInBuilding('');
      setDescription('');
      setIsSafeguarding(false);
      qc.invalidateQueries({ queryKey: ['incidents'] });
    },
  });

  const patternData = useMemo(() => {
    const counts: Record<string, number> = {};
    incidents.forEach((i: any) => {
      counts[i.incident_type] = (counts[i.incident_type] || 0) + 1;
    });
    return Object.entries(counts).map(([type, count]) => ({ type, count }));
  }, [incidents]);

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incident Log & Pattern Analysis"
        subtitle={`High and Critical incidents automatically escalate to management (${selectedBuilding?.name}).`}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-base font-bold">Report Incident</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addIncident.mutate();
            }}
            className="space-y-3"
          >
            <input type="text" required value={incidentType} onChange={(e) => setIncidentType(e.target.value)} placeholder="Incident type (e.g. Fall, Medication Error)" className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3" />
            <div className="grid gap-2 sm:grid-cols-2">
              <select value={severity} onChange={(e) => setSeverity(e.target.value as any)} className="min-h-[48px] rounded-xl border border-slate-300 px-3">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
              <input type="text" required value={locationInBuilding} onChange={(e) => setLocationInBuilding(e.target.value)} placeholder="Location in building" className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
            </div>
            <textarea rows={3} required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe what happened…" className="w-full rounded-xl border border-slate-300 p-3" />
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={isSafeguarding} onChange={(e) => setIsSafeguarding(e.target.checked)} className="h-4 w-4" />
              Flag as Safeguarding Concern
            </label>
            <Button type="submit" disabled={addIncident.isPending}>Submit Incident</Button>
          </form>
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-bold">Incident Patterns by Type</h2>
          {patternData.length === 0 ? (
            <p className="text-sm text-slate-600">No incident pattern data yet.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={patternData}>
                  <XAxis dataKey="type" fontSize={12} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0F766E" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {incidents.length === 0 ? (
        <EmptyState title="No incidents recorded" description="Submitted incidents will appear here." />
      ) : (
        <div className="space-y-3">
          {incidents.map((inc: any) => (
            <Card key={inc.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold">{inc.incident_type}</span>
                  <StatusBadge tone={inc.severity === 'critical' || inc.severity === 'high' ? 'danger' : 'warning'}>{inc.severity}</StatusBadge>
                  {inc.is_safeguarding && <StatusBadge tone="danger">Safeguarding</StatusBadge>}
                </div>
                <span className="text-xs text-slate-500">{new Date(inc.occurred_at).toLocaleString('en-GB')}</span>
              </div>
              <p className="mt-2 text-sm text-slate-700">{inc.description}</p>
              <p className="mt-1 text-xs text-slate-500">Location: {inc.location_in_building} · Reported by {inc.profiles?.full_name}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
