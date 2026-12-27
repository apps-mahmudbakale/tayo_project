import {  useEffect, useState  } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function LiveEmarPage() {
  const { selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const [selectedSuId, setSelectedSuId] = useState('');
  const today = new Date().toISOString().slice(0, 10);

  const { data: serviceUsers = [] } = useQuery({
    queryKey: ['emar-sus', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('service_users')
        .select('id, full_name')
        .eq('building_id', selectedBuilding!.id)
        .eq('status', 'active')
        .order('full_name');
      return data || [];
    },
  });

  useEffect(() => {
    if (!selectedSuId && serviceUsers.length > 0) {
      setSelectedSuId(serviceUsers[0].id);
    }
  }, [serviceUsers, selectedSuId]);

  useEffect(() => {
    if (!selectedBuilding?.id) return;
    const channel = supabase
      .channel(`emar:${selectedBuilding.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'medication_tasks', filter: `building_id=eq.${selectedBuilding.id}` },
        () => {
          qc.invalidateQueries({ queryKey: ['emar-grid'] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedBuilding?.id, qc]);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['emar-grid', selectedSuId, today],
    enabled: Boolean(selectedSuId),
    queryFn: async () => {
      const { data } = await supabase
        .from('medication_tasks')
        .select('*, medication_protocols(dose, route, medications(name, strength))')
        .eq('service_user_id', selectedSuId)
        .eq('due_date', today)
        .order('planned_time');
      return data || [];
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live eMAR Chart"
        subtitle={`Real-time Electronic Medication Administration Record for ${today}`}
        action={
          <Button variant="outline" className="hidden md:inline-flex" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print eMAR
          </Button>
        }
      />

      <div className="max-w-sm">
        <label htmlFor="emar-su" className="mb-1 block text-sm font-semibold text-slate-700">
          Select Service User
        </label>
        <select
          id="emar-su"
          value={selectedSuId}
          onChange={(e) => setSelectedSuId(e.target.value)}
          className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3"
        >
          {serviceUsers.map((su: any) => (
            <option key={su.id} value={su.id}>
              {su.full_name}
            </option>
          ))}
        </select>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          title="No scheduled eMAR doses today"
          description="Regular medication schedules for this service user will appear in the eMAR grid."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Medication</th>
                <th className="px-4 py-3">Dose & Route</th>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {tasks.map((t: any) => (
                <tr key={t.id}>
                  <td className="px-4 py-4 font-semibold">
                    {t.medication_protocols?.medications?.name} {t.medication_protocols?.medications?.strength}
                  </td>
                  <td className="px-4 py-4">
                    {t.medication_protocols?.dose} · {t.medication_protocols?.route}
                  </td>
                  <td className="px-4 py-4 tabular-nums">{t.planned_time.slice(0, 5)}</td>
                  <td className="px-4 py-4">
                    <StatusBadge
                      tone={
                        t.status === 'given'
                          ? 'success'
                          : t.status === 'not_given'
                            ? 'danger'
                            : t.status === 'refused'
                              ? 'neutral'
                              : 'info'
                      }
                    >
                      {t.status.replace('_', ' ')}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
