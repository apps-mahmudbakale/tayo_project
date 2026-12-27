import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function AuditHistoryPage() {
  const { profile } = useAuth();

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['audit-logs', profile?.organisation_id],
    enabled: Boolean(profile?.organisation_id),
    queryFn: async () => {
      const { data } = await supabase
        .from('audit_logs')
        .select('*, profiles:actor_id(full_name)')
        .eq('organisation_id', profile!.organisation_id)
        .order('created_at', { ascending: false })
        .limit(100);
      return data || [];
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Immutable Audit History"
        subtitle="Append-only database log of logins, care record changes, overrides, approvals, and exports."
      />

      {logs.length === 0 ? (
        <EmptyState title="No audit events yet" description="Audit entries are recorded automatically." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Record</th>
                <th className="px-4 py-3">Reason / Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {logs.map((l: any) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 whitespace-nowrap">{new Date(l.created_at).toLocaleString('en-GB')}</td>
                  <td className="px-4 py-3 font-medium">{l.profiles?.full_name || 'System'}</td>
                  <td className="px-4 py-3"><StatusBadge tone="info">{l.action}</StatusBadge></td>
                  <td className="px-4 py-3 font-mono text-xs">{l.record_type}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{l.reason || JSON.stringify(l.new_state || {})}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
