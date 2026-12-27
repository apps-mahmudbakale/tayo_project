import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function MyDetailsPage() {
  const { profile } = useAuth();
  const qc = useQueryClient();

  const [phone, setPhone] = useState(profile?.phone || '');
  const [emgName, setEmgName] = useState(profile?.emergency_contact?.name || '');
  const [emgPhone, setEmgPhone] = useState(profile?.emergency_contact?.phone || '');
  const [saved, setSaved] = useState(false);

  const { data: certs = [] } = useQuery({
    queryKey: ['my-certs', profile?.id],
    enabled: Boolean(profile?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('staff_events')
        .select('*')
        .eq('user_id', profile!.id)
        .in('event_type', ['training', 'dbs', 'right_to_work'])
        .order('event_date', { ascending: false });
      return data || [];
    },
  });

  const saveContact = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('profiles')
        .update({
          phone: phone.trim() || null,
          emergency_contact: { name: emgName.trim(), phone: emgPhone.trim() },
        })
        .eq('id', profile!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      setSaved(true);
      qc.invalidateQueries({ queryKey: ['my-certs'] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="My Details" subtitle="Update your contact and emergency details. Role and building assignments are managed by HR." />

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-lg font-bold">Profile & Contact Details</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveContact.mutate();
            }}
            className="space-y-3"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">Full Name & Role</label>
              <p className="font-semibold">{profile?.full_name} ({profile?.role_id.replace('_', ' ')})</p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold">Phone</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold">Emergency Contact Name</label>
              <input type="text" value={emgName} onChange={(e) => setEmgName(e.target.value)} className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold">Emergency Contact Phone</label>
              <input type="tel" value={emgPhone} onChange={(e) => setEmgPhone(e.target.value)} className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3" />
            </div>
            {saved && <p className="text-sm font-semibold text-emerald-700">Contact details updated.</p>}
            <Button type="submit" disabled={saveContact.isPending}>Save Contact Details</Button>
          </form>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-bold">Training, DBS & Right-to-Work</h2>
          {certs.length === 0 ? (
            <p className="text-sm text-slate-600">No training or compliance certificates recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {certs.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
                  <div>
                    <p className="font-semibold">{c.title}</p>
                    <p className="text-xs text-slate-500">Completed: {c.event_date}</p>
                  </div>
                  <StatusBadge tone={c.expiry_date && c.expiry_date < new Date().toISOString().slice(0, 10) ? 'danger' : 'success'}>
                    {c.expiry_date ? `Exp: ${c.expiry_date}` : 'Valid'}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
