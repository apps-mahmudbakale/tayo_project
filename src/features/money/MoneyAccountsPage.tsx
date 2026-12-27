import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function MoneyAccountsPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [countedBalance, setCountedBalance] = useState('');

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ['fin-accounts', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('financial_accounts')
        .select('*, service_users(full_name)')
        .eq('building_id', selectedBuilding!.id);
      return data || [];
    },
  });

  const activeAccount = accounts.find((a: any) => a.id === selectedAccountId) || accounts[0];

  const { data: ledger = [] } = useQuery({
    queryKey: ['fin-ledger', activeAccount?.id],
    enabled: Boolean(activeAccount?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('financial_transactions')
        .select('*, recorder:recorded_by(full_name)')
        .eq('account_id', activeAccount.id)
        .order('created_at', { ascending: false });
      return data || [];
    },
  });

  const reconcileMutation = useMutation({
    mutationFn: async () => {
      if (!activeAccount) return;
      const month = new Date().toISOString().slice(0, 7);
      const { error } = await supabase.from('financial_reconciliations').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        account_id: activeAccount.id,
        period_month: month,
        expected_balance: Number(activeAccount.current_balance),
        counted_balance: Number(countedBalance),
        reconciled_by: profile!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setCountedBalance('');
      qc.invalidateQueries({ queryKey: ['fin-accounts'] });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Money Management – Accounts"
        subtitle="Service-user financial accounts, immutable ledger, and monthly cash reconciliation."
      />

      {accounts.length === 0 ? (
        <EmptyState title="No service user accounts" description="Service user financial accounts will appear here." />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <label className="mb-1 block text-sm font-semibold">Service User Account</label>
              <select
                value={activeAccount?.id || ''}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
              >
                {accounts.map((a: any) => (
                  <option key={a.id} value={a.id}>
                    {a.service_users?.full_name} — £{Number(a.current_balance).toFixed(2)}
                  </option>
                ))}
              </select>
              {activeAccount && (
                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-sm text-slate-600">Current Balance</span>
                  <span className="text-3xl font-bold tabular-nums text-teal-800">
                    £{Number(activeAccount.current_balance).toFixed(2)}
                  </span>
                </div>
              )}
            </Card>

            <Card>
              <h2 className="mb-2 text-base font-bold">Monthly Cash Reconciliation</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  reconcileMutation.mutate();
                }}
                className="flex gap-2"
              >
                <input
                  type="number"
                  step="0.01"
                  required
                  value={countedBalance}
                  onChange={(e) => setCountedBalance(e.target.value)}
                  placeholder="Counted cash (£)"
                  className="min-h-[48px] flex-1 rounded-xl border border-slate-300 px-3"
                />
                <Button type="submit" disabled={reconcileMutation.isPending}>Reconcile</Button>
              </form>
            </Card>
          </div>

          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Recorder</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {ledger.map((tx: any) => (
                  <tr key={tx.id}>
                    <td className="px-4 py-3">{new Date(tx.created_at).toLocaleDateString('en-GB')}</td>
                    <td className="px-4 py-3 font-semibold">{tx.tx_type}</td>
                    <td className="px-4 py-3 tabular-nums">£{Number(tx.amount).toFixed(2)}</td>
                    <td className="px-4 py-3">{tx.recorder?.full_name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={tx.approval_status === 'approved' ? 'success' : 'warning'}>{tx.approval_status}</StatusBadge>
                    </td>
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
