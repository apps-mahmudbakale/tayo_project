import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { canPerform } from '@/lib/permissions';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function LeaveRequestsPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const canApprove = profile ? canPerform(profile.role_id, 'workforce.approve') || ['manager', 'hr', 'deputy_hr', 'head_of_operations'].includes(profile.role_id) : false;

  const [leaveType, setLeaveType] = useState<'annual_leave' | 'sick_leave' | 'unpaid' | 'other'>('annual_leave');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['leave-requests', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('leave_requests')
        .select('*, staff:user_id(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('created_at', { ascending: false });
      return data || [];
    },
  });

  const submitLeave = useMutation({
    mutationFn: async () => {
      setError(null);
      const overlap = requests.some(
        (r: any) =>
          r.user_id === profile!.id &&
          r.status === 'approved' &&
          startDate <= r.end_date &&
          endDate >= r.start_date,
      );
      if (overlap) throw new Error('Leave dates overlap with an already approved leave request.');

      const { error: err } = await supabase.from('leave_requests').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        user_id: profile!.id,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        notes: notes.trim() || null,
      });
      if (err) throw err;
    },
    onSuccess: () => {
      setStartDate('');
      setEndDate('');
      setNotes('');
      qc.invalidateQueries({ queryKey: ['leave-requests'] });
    },
    onError: (err: any) => setError(err?.message),
  });

  const decideLeave = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'approved' | 'declined' }) => {
      const { error: err } = await supabase
        .from('leave_requests')
        .update({ status, decided_by: profile!.id, decided_at: new Date().toISOString() })
        .eq('id', id);
      if (err) throw err;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-requests'] }),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Leave Requests" subtitle="Request annual or other leave. Overlapping approved leave is blocked." />

      <Card>
        <h2 className="mb-3 text-base font-bold">Request Leave</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitLeave.mutate();
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <select value={leaveType} onChange={(e) => setLeaveType(e.target.value as any)} className="min-h-[48px] rounded-xl border border-slate-300 px-3">
            <option value="annual_leave">Annual Leave</option>
            <option value="sick_leave">Sick Leave</option>
            <option value="unpaid">Unpaid Leave</option>
            <option value="other">Other</option>
          </select>
          <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" className="min-h-[48px] rounded-xl border border-slate-300 px-3 sm:col-span-3" />
          {error && <p role="alert" className="text-sm font-semibold text-red-700 sm:col-span-3">{error}</p>}
          <div className="sm:col-span-3">
            <Button type="submit" disabled={submitLeave.isPending}>Submit Request</Button>
          </div>
        </form>
      </Card>

      {requests.length === 0 ? (
        <EmptyState title="No leave requests" description="Submitted leave requests will appear here." />
      ) : (
        <div className="space-y-3">
          {requests.map((r: any) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-bold">{r.staff?.full_name} · {r.leave_type.replace('_', ' ')}</p>
                <p className="text-sm text-slate-600">{r.start_date} to {r.end_date}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge tone={r.status === 'approved' ? 'success' : r.status === 'declined' ? 'danger' : 'warning'}>
                  {r.status}
                </StatusBadge>
                {canApprove && r.status === 'requested' && r.user_id !== profile?.id && (
                  <>
                    <Button size="sm" onClick={() => decideLeave.mutate({ id: r.id, status: 'approved' })}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => decideLeave.mutate({ id: r.id, status: 'declined' })}>Decline</Button>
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
