import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { canPerform } from '@/lib/permissions';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function MoneyAppPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const canApprove = profile ? canPerform(profile.role_id, 'finance.approve') : false;

  const [txType, setTxType] = useState<'cash_issued' | 'cash_received' | 'purchase'>('cash_issued');
  const [amount, setAmount] = useState('');
  const [senderName, setSenderName] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: txs = [], isLoading } = useQuery({
    queryKey: ['money-app', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('financial_transactions')
        .select('*, recorder:recorded_by(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .eq('source', 'app')
        .order('created_at', { ascending: false })
        .limit(50);
      return data || [];
    },
  });

  const createTx = useMutation({
    mutationFn: async () => {
      setError(null);
      const amt = Number(amount);
      if (!Number.isFinite(amt) || amt <= 0) throw new Error('Amount must be positive.');
      const { error: err } = await supabase.from('financial_transactions').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        source: 'app',
        tx_type: txType,
        amount: amt,
        sender_name: senderName.trim() || null,
        receiver_name: receiverName.trim() || null,
        description: description.trim() || null,
        recorded_by: profile!.id,
        requires_dual_approval: amt > 50,
      });
      if (err) throw err;
    },
    onSuccess: () => {
      setAmount('');
      setSenderName('');
      setReceiverName('');
      setDescription('');
      qc.invalidateQueries({ queryKey: ['money-app'] });
    },
    onError: (err: any) => setError(err?.message),
  });

  const decideTx = useMutation({
    mutationFn: async ({ id, decision, reason }: { id: string; decision: 'approved' | 'rejected'; reason?: string }) => {
      const { error: err } = await supabase.rpc('rpc_post_financial_approval', {
        p_transaction_id: id,
        p_decision: decision,
        p_reason: reason || null,
      });
      if (err) throw err;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['money-app'] }),
    onError: (err: any) => setError(err?.message),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Money Management – App"
        subtitle={`Cash issued, cash received, and purchases in ${selectedBuilding?.name}. Self-approval is blocked server-side.`}
      />

      <Card>
        <h2 className="mb-3 text-base font-bold">Record Cash / App Transaction</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTx.mutate();
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <select value={txType} onChange={(e) => setTxType(e.target.value as any)} className="min-h-[48px] rounded-xl border border-slate-300 px-3">
            <option value="cash_issued">Cash Issued</option>
            <option value="cash_received">Cash Received</option>
            <option value="purchase">Purchase</option>
          </select>
          <input type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (£)" className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <input type="text" value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Sender name" className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <input type="text" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} placeholder="Receiver name" className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description / Receipt reference" className="min-h-[48px] rounded-xl border border-slate-300 px-3 sm:col-span-2" />
          {error && <p role="alert" className="text-sm font-semibold text-red-700 sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={createTx.isPending}>Submit Transaction</Button>
          </div>
        </form>
      </Card>

      {txs.length === 0 ? (
        <EmptyState title="No app transactions" description="Recorded cash transactions will appear here." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Recorder</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {txs.map((t: any) => (
                <tr key={t.id}>
                  <td className="px-4 py-4 font-semibold">{t.tx_type.replace('_', ' ')}</td>
                  <td className="px-4 py-4 tabular-nums font-bold">£{Number(t.amount).toFixed(2)}</td>
                  <td className="px-4 py-4">{t.recorder?.full_name}</td>
                  <td className="px-4 py-4">
                    <StatusBadge tone={t.approval_status === 'approved' ? 'success' : t.approval_status === 'rejected' ? 'danger' : 'warning'}>
                      {t.approval_status}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-4">
                    {canApprove && t.approval_status === 'pending' && t.recorded_by !== profile?.id && (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => decideTx.mutate({ id: t.id, decision: 'approved' })}>Approve</Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            const reason = window.prompt('Reason for rejection:');
                            if (reason?.trim()) decideTx.mutate({ id: t.id, decision: 'rejected', reason: reason.trim() });
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    )}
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
