import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function StaffEventsPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['staff-events', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('staff_events')
        .select('*, staff:user_id(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('event_date', { ascending: false });
      return data || [];
    },
  });

  const ackMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('staff_events')
        .update({ acknowledged_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['staff-events'] }),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Staff Events" subtitle="Supervisions, appraisals, training, and team meetings." />
      {events.length === 0 ? (
        <EmptyState title="No staff events" description="Supervisions, appraisals, and training records will appear here." />
      ) : (
        <div className="space-y-3">
          {events.map((ev: any) => (
            <Card key={ev.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-bold">{ev.title} ({ev.event_type})</p>
                <p className="text-sm text-slate-600">{ev.staff?.full_name} · {ev.event_date}</p>
              </div>
              <div className="flex items-center gap-2">
                {ev.acknowledged_at ? (
                  <StatusBadge tone="success">Acknowledged</StatusBadge>
                ) : ev.user_id === profile?.id ? (
                  <Button size="sm" onClick={() => ackMutation.mutate(ev.id)}>Acknowledge</Button>
                ) : (
                  <StatusBadge tone="warning">Pending Ack</StatusBadge>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
