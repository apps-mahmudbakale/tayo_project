import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function MedicationStorePage() {
  const { selectedBuilding } = useAuth();

  const { data: stock = [], isLoading } = useQuery({
    queryKey: ['med-stock', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('medication_stock')
        .select('*, medications(name, strength, form), service_users(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('expiry_date');
      return data || [];
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  const today = new Date().toISOString().slice(0, 10);
  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Medication Store"
        subtitle={`Inventory, expiry monitoring, and reorder thresholds for ${selectedBuilding?.name}`}
      />

      {stock.length === 0 ? (
        <EmptyState title="No medication stock recorded" description="Stock receipts and balances will appear here." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Medicine</th>
                <th className="px-4 py-3">Service User</th>
                <th className="px-4 py-3">Quantity</th>
                <th className="px-4 py-3">Expiry Date</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {stock.map((s: any) => {
                const expired = s.expiry_date < today;
                const expiring = !expired && s.expiry_date <= in30Days;
                const low = Number(s.quantity) <= Number(s.reorder_level);
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-4 font-semibold">
                      {s.medications?.name} {s.medications?.strength}
                    </td>
                    <td className="px-4 py-4">{s.service_users?.full_name || 'Building Stock'}</td>
                    <td className="px-4 py-4 tabular-nums">{s.quantity} {s.unit}</td>
                    <td className="px-4 py-4">{s.expiry_date}</td>
                    <td className="px-4 py-4">
                      {expired ? (
                        <StatusBadge tone="danger">Expired (Blocked)</StatusBadge>
                      ) : expiring ? (
                        <StatusBadge tone="warning">Expiring Soon</StatusBadge>
                      ) : low ? (
                        <StatusBadge tone="warning">Low Stock</StatusBadge>
                      ) : (
                        <StatusBadge tone="success">OK</StatusBadge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
