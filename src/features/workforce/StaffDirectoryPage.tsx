import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Card, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function StaffDirectoryPage() {
  const { profile } = useAuth();

  const { data: staff = [], isLoading } = useQuery({
    queryKey: ['staff-directory', profile?.organisation_id],
    enabled: Boolean(profile?.organisation_id),
    queryFn: async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, username, role_id, phone, active, user_buildings(buildings(name))')
        .eq('organisation_id', profile!.organisation_id)
        .order('full_name');
      return data || [];
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Staff Directory" subtitle="Organisation staff profiles, roles, and building assignments." />
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Username</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Buildings</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {staff.map((s: any) => (
              <tr key={s.id}>
                <td className="px-4 py-4 font-semibold">{s.full_name}</td>
                <td className="px-4 py-4 font-mono text-xs">{s.username}</td>
                <td className="px-4 py-4">{s.role_id.replace('_', ' ')}</td>
                <td className="px-4 py-4 text-xs">
                  {(s.user_buildings || []).map((ub: any) => ub.buildings?.name).filter(Boolean).join(', ') || 'Org-wide'}
                </td>
                <td className="px-4 py-4">
                  <StatusBadge tone={s.active ? 'success' : 'neutral'}>{s.active ? 'Active' : 'Inactive'}</StatusBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
