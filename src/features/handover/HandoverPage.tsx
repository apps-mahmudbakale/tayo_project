import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function HandoverPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'awaiting' | 'received' | 'sent'>('awaiting');

  const { data: handovers = [], isLoading } = useQuery({
    queryKey: ['handovers', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('handovers')
        .select('*, writer:written_by(full_name), receiver:expected_receiver_id(full_name), handover_acknowledgements(*)')
        .eq('building_id', selectedBuilding!.id)
        .order('written_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data || [];
    },
  });

  const ackMutation = useMutation({
    mutationFn: async (handoverId: string) => {
      const { error } = await supabase.from('handover_acknowledgements').insert({
        handover_id: handoverId,
        user_id: profile!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['handovers'] }),
  });

  if (isLoading) return <LoadingSkeleton />;

  const filtered = handovers.filter((h: any) => {
    const acked = (h.handover_acknowledgements || []).length > 0;
    if (tab === 'awaiting') return !acked;
    if (tab === 'received') return h.expected_receiver_id === profile?.id;
    return h.written_by === profile?.id;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Handover"
        subtitle={`Handovers in ${selectedBuilding?.name}. Incoming staff must acknowledge before starting a shift.`}
      />

      <div className="flex gap-2">
        {(['awaiting', 'received', 'sent'] as const).map((t) => (
          <Button
            key={t}
            variant={tab === t ? 'primary' : 'outline'}
            onClick={() => setTab(t)}
          >
            {t === 'awaiting' ? 'Awaiting Acceptance' : t === 'received' ? 'Received' : 'Sent'}
          </Button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No handovers in this view"
          description="Handovers are created automatically during shift closure."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((h: any) => {
            const ack = (h.handover_acknowledgements || [])[0];
            return (
              <Card key={h.id}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-slate-500">
                      Written by <span className="font-semibold text-slate-800">{h.writer?.full_name}</span> at{' '}
                      {new Date(h.written_at).toLocaleString('en-GB')} · For{' '}
                      <span className="font-semibold text-slate-800">{h.receiver?.full_name || 'Incoming shift'}</span>
                    </p>
                  </div>
                  {ack ? (
                    <StatusBadge tone="success">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Accepted {new Date(ack.acknowledged_at).toLocaleTimeString('en-GB')}
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="danger">Not accepted</StatusBadge>
                  )}
                </div>

                <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-base text-slate-800">
                  {h.body}
                </p>

                {!ack && h.expected_receiver_id === profile?.id && (
                  <div className="mt-4">
                    <Button onClick={() => ackMutation.mutate(h.id)} disabled={ackMutation.isPending}>
                      I have read and accept this handover
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
