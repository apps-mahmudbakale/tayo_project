import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader } from '@/components/ui/primitives';

export function ServiceUserEvents() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const [serviceUserId, setServiceUserId] = useState('');
  const [eventType, setEventType] = useState('');
  const [summary, setSummary] = useState('');

  const { data: serviceUsers = [] } = useQuery({
    queryKey: ['su-list-events', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase.from('service_users').select('id, full_name').eq('building_id', selectedBuilding!.id).order('full_name');
      return data || [];
    },
  });

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['service-user-events', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('service_user_events')
        .select('*, service_users(full_name), profiles:recorded_by(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('occurred_at', { ascending: false })
        .limit(50);
      return data || [];
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('service_user_events').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        service_user_id: serviceUserId,
        event_type: eventType,
        summary: summary.trim(),
        recorded_by: profile!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setSummary('');
      qc.invalidateQueries({ queryKey: ['service-user-events'] });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Service User Events" subtitle={`Admissions, appointments, hospital visits, and reviews in ${selectedBuilding?.name}`} />

      <Card>
        <h2 className="mb-3 text-base font-bold">Record Event</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addMutation.mutate();
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <select value={serviceUserId} onChange={(e) => setServiceUserId(e.target.value)} required className="min-h-[48px] rounded-xl border border-slate-300 px-3">
            <option value="">Select service user…</option>
            {serviceUsers.map((su: any) => <option key={su.id} value={su.id}>{su.full_name}</option>)}
          </select>
          <select value={eventType} onChange={(e) => setEventType(e.target.value)} required className="min-h-[48px] rounded-xl border border-slate-300 px-3">
            <option value="">Event type…</option>
            <option value="Appointment">Appointment</option>
            <option value="Hospital Visit">Hospital Visit</option>
            <option value="Review">Care Review</option>
            <option value="Admission">Admission</option>
            <option value="Other">Other</option>
          </select>
          <input type="text" value={summary} onChange={(e) => setSummary(e.target.value)} required placeholder="Summary…" className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <div className="sm:col-span-3">
            <Button type="submit" disabled={addMutation.isPending}>Save Event</Button>
          </div>
        </form>
      </Card>

      {events.length === 0 ? (
        <EmptyState title="No events recorded" description="Service user events will appear here." />
      ) : (
        <div className="space-y-3">
          {events.map((ev: any) => (
            <Card key={ev.id}>
              <div className="flex justify-between text-sm">
                <span className="font-bold">{ev.service_users?.full_name} · {ev.event_type}</span>
                <span className="text-slate-500">{new Date(ev.occurred_at).toLocaleString('en-GB')}</span>
              </div>
              <p className="mt-1 text-sm text-slate-700">{ev.summary}</p>
              <p className="mt-1 text-xs text-slate-500">Recorded by {ev.profiles?.full_name}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
