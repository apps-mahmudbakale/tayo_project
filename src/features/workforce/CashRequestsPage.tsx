import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function CashRequestsPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const canApprove = ['manager', 'head_of_operations', 'ceo'].includes(profile?.role_id || '');

  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [dateNeeded, setDateNeeded] = useState(() => new Date().toISOString().slice(0, 10));

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['cash-requests', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('cash_requests')
        .select('*, staff:user_id(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('created_at', { ascending: false });
      return data || [];
    },
  });

  const submitCash = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('cash_requests').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        user_id: profile!.id,
        amount: Number(amount),
        purpose: purpose.trim(),
        date_needed: dateNeeded,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setAmount('');
      setPurpose('');
      qc.invalidateQueries({ queryKey: ['cash-requests'] });
    },
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from('cash_requests')
        .update({ status, approved_by: profile!.id, approved_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cash-requests'] }),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Cash Requests" subtitle="Request cash for shopping and service-user expenses." />

      <Card>
        <h2 className="mb-3 text-base font-bold">New Cash Request</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitCash.mutate();
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <input type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (£)" className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <input type="date" required value={dateNeeded} onChange={(e) => setDateNeeded(e.target.value)} className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <input type="text" required value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Purpose" className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <div className="sm:col-span-3">
            <Button type="submit" disabled={submitCash.isPending}>Submit Request</Button>
          </div>
        </form>
      </Card>

      {requests.length === 0 ? (
        <EmptyState title="No cash requests" description="Cash requests will appear here." />
      ) : (
        <div className="space-y-3">
          {requests.map((r: any) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-bold">£{Number(r.amount).toFixed(2)} — {r.staff?.full_name}</p>
                <p className="text-sm text-slate-600">{r.purpose} · Needed {r.date_needed}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge tone={r.status === 'approved' || r.status === 'closed' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>
                  {r.status.replace('_', ' ')}
                </StatusBadge>
                {canApprove && r.status === 'requested' && r.user_id !== profile?.id && (
                  <>
                    <Button size="sm" onClick={() => updateStatus.mutate({ id: r.id, status: 'approved' })}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => updateStatus.mutate({ id: r.id, status: 'rejected' })}>Reject</Button>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
