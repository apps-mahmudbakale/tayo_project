import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function ComplaintsPage() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();

  const [complainantType, setComplainantType] = useState<'service_user' | 'relative' | 'staff' | 'visitor' | 'other'>('relative');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');

  const { data: complaints = [], isLoading } = useQuery({
    queryKey: ['complaints', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('complaints')
        .select('*, complaint_updates(*)')
        .eq('building_id', selectedBuilding!.id)
        .order('received_on', { ascending: false });
      return data || [];
    },
  });

  const addComplaint = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('complaints').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        complainant_type: complainantType,
        category: category.trim(),
        description: description.trim(),
        received_by: profile!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setCategory('');
      setDescription('');
      qc.invalidateQueries({ queryKey: ['complaints'] });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Complaints Log"
        subtitle="Complaints can never be silently deleted. All corrections and outcomes are recorded as updates."
      />

      <Card>
        <h2 className="mb-3 text-base font-bold">Log New Complaint</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addComplaint.mutate();
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <select value={complainantType} onChange={(e) => setComplainantType(e.target.value as any)} className="min-h-[48px] rounded-xl border border-slate-300 px-3">
            <option value="service_user">Service User</option>
            <option value="relative">Relative</option>
            <option value="staff">Staff</option>
            <option value="visitor">Visitor</option>
            <option value="other">Other</option>
          </select>
          <input type="text" required value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="min-h-[48px] rounded-xl border border-slate-300 px-3" />
          <textarea rows={2} required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Complaint details…" className="rounded-xl border border-slate-300 p-3 sm:col-span-2" />
          <div className="sm:col-span-2">
            <Button type="submit" disabled={addComplaint.isPending}>Save Complaint</Button>
          </div>
        </form>
      </Card>

      {complaints.length === 0 ? (
        <EmptyState title="No complaints logged" description="Recorded complaints and investigation updates will appear here." />
      ) : (
        <div className="space-y-3">
          {complaints.map((c: any) => (
            <Card key={c.id}>
              <div className="flex items-center justify-between">
                <span className="font-bold">{c.category} ({c.complainant_type.replace('_', ' ')})</span>
                <StatusBadge tone={c.status === 'resolved' ? 'success' : c.status === 'escalated' ? 'danger' : 'warning'}>{c.status}</StatusBadge>
              </div>
              <p className="mt-2 text-sm text-slate-700">{c.description}</p>
              <p className="mt-1 text-xs text-slate-500">Received: {c.received_on}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
