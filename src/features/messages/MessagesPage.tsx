import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function MessagesPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const [body, setBody] = useState('');

  const { data: serviceUsers = [] } = useQuery({
    queryKey: ['msg-su-names', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase.from('service_users').select('full_name').eq('building_id', selectedBuilding!.id);
      return data || [];
    },
  });

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['messages', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('messages')
        .select('*, sender:sender_id(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('created_at', { ascending: false })
        .limit(50);
      return data || [];
    },
  });

  const containsSuName = serviceUsers.some((su: any) =>
    body.toLowerCase().includes(su.full_name.toLowerCase()),
  );

  const sendMessage = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('messages').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        sender_id: profile!.id,
        body: body.trim(),
        contains_su_flag: containsSuName,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: ['messages'] });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Messages"
        subtitle="Operational messaging only. Care records must be entered in Daily Notes or Handover."
      />

      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage.mutate();
          }}
          className="space-y-3"
        >
          <textarea
            rows={2}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a message to building staff…"
            className="w-full rounded-xl border border-slate-300 p-3"
          />
          {containsSuName && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4" />
              Service user name detected. Messages must not replace official Daily Notes or Handovers.
            </div>
          )}
          <Button type="submit" disabled={sendMessage.isPending}>
            <Send className="h-4 w-4" /> Send Message
          </Button>
        </form>
      </Card>

      {messages.length === 0 ? (
        <EmptyState title="No messages yet" description="Messages sent within this building will appear here." />
      ) : (
        <div className="space-y-3">
          {messages.map((m: any) => (
            <Card key={m.id}>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-900">{m.sender?.full_name}</span>
                <span>{new Date(m.created_at).toLocaleString('en-GB')}</span>
              </div>
              <p className="mt-2 text-sm text-slate-800">{m.body}</p>
              {m.contains_su_flag && (
                <div className="mt-2">
                  <StatusBadge tone="warning">Flagged: Contains service user name</StatusBadge>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
