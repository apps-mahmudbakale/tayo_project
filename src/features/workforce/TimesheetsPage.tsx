import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function TimesheetsPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const canApprove = ['manager', 'hr', 'deputy_hr', 'head_of_operations'].includes(profile?.role_id || '');

  const { data: timesheets = [], isLoading } = useQuery({
    queryKey: ['timesheets', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('timesheets')
        .select('*, staff:user_id(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('clocked_in_at', { ascending: false })
        .limit(100);
      return data || [];
    },
  });

  const approveMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('timesheets')
        .update({ approval_status: 'approved', approved_by: profile!.id, approved_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['timesheets'] }),
  });

  function exportPayrollCsv() {
    if (!timesheets.length) return;
    const headers = ['Staff', 'Clocked In', 'Clocked Out', 'Worked Hours', 'Flagged', 'Status'];
    const rows = timesheets.map((t: any) => [
      t.staff?.full_name || '',
      t.clocked_in_at,
      t.clocked_out_at,
      (t.worked_minutes / 60).toFixed(2),
      t.flagged ? `Yes (${t.flag_reason || ''})` : 'No',
      t.approval_status,
    ]);
    const csv = [headers.join(','), ...rows.map((r: any[]) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timesheets-${selectedBuilding?.name || 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Timesheets"
        subtitle="Automatically generated from actual clock-in and clock-out times upon shift closure."
        action={
          canApprove && (
            <Button variant="outline" onClick={exportPayrollCsv} disabled={!timesheets.length}>
              <Download className="h-4 w-4" /> Export Payroll CSV
            </Button>
          )
        }
      />

      {timesheets.length === 0 ? (
        <EmptyState title="No timesheets generated yet" description="Timesheets are created automatically when shifts close." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Clocked In</th>
                <th className="px-4 py-3">Clocked Out</th>
                <th className="px-4 py-3">Worked Hours</th>
                <th className="px-4 py-3">Flagged</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {timesheets.map((t: any) => (
                <tr key={t.id}>
                  <td className="px-4 py-4 font-semibold">{t.staff?.full_name}</td>
                  <td className="px-4 py-4">{new Date(t.clocked_in_at).toLocaleString('en-GB')}</td>
                  <td className="px-4 py-4">{new Date(t.clocked_out_at).toLocaleString('en-GB')}</td>
                  <td className="px-4 py-4 tabular-nums font-bold">{(t.worked_minutes / 60).toFixed(2)} hrs</td>
                  <td className="px-4 py-4">
                    {t.flagged ? <StatusBadge tone="danger">{t.flag_reason || 'Flagged'}</StatusBadge> : '—'}
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge tone={t.approval_status === 'approved' ? 'success' : 'warning'}>
                      {t.approval_status}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-4">
                    {canApprove && t.approval_status === 'pending' && (
                      <Button size="sm" onClick={() => approveMutation.mutate(t.id)}>Approve</Button>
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
