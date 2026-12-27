import {  useMemo, useState  } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, User } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { canPerform } from '@/lib/permissions';
import {
  Button,
  Card,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  StatusBadge,
} from '@/components/ui/primitives';

export function ServiceUsersDirectory() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [fullName, setFullName] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [admissionDate, setAdmissionDate] = useState(() => new Date().toISOString().slice(0, 10));

  const canCreate = profile ? canPerform(profile.role_id, 'service_users.create') : false;

  const { data: users = [], isLoading, error, refetch } = useQuery({
    queryKey: ['service-users', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('service_users')
        .select('*, profiles:key_worker_id(full_name)')
        .eq('building_id', selectedBuilding!.id)
        .order('full_name');
      if (err) throw err;
      return data || [];
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      const { error: err } = await supabase.from('service_users').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        full_name: fullName.trim(),
        room_number: roomNumber.trim() || null,
        admission_date: admissionDate,
      });
      if (err) throw err;
    },
    onSuccess: () => {
      setFullName('');
      setRoomNumber('');
      setShowAdd(false);
      qc.invalidateQueries({ queryKey: ['service-users'] });
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u: any) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (q && !u.full_name.toLowerCase().includes(q) && !(u.room_number || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [users, search, statusFilter]);

  if (isLoading) return <LoadingSkeleton />;
  if (error) {
    return (
      <Card>
        <p className="text-red-700">We could not load service users.</p>
        <Button className="mt-3" onClick={() => refetch()}>
          Try again
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Service Users"
        subtitle={`Active residents and profiles in ${selectedBuilding?.name}`}
        action={
          canCreate && (
            <Button onClick={() => setShowAdd((v) => !v)}>
              <Plus className="h-5 w-5" /> Admit Service User
            </Button>
          )
        }
      />

      {showAdd && (
        <Card>
          <h2 className="mb-4 text-lg font-bold">New Service User Admission</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addMutation.mutate();
            }}
            className="grid gap-4 sm:grid-cols-3"
          >
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name"
              className="min-h-[48px] rounded-xl border border-slate-300 px-3"
            />
            <input
              type="text"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="Room number"
              className="min-h-[48px] rounded-xl border border-slate-300 px-3"
            />
            <input
              type="date"
              required
              value={admissionDate}
              onChange={(e) => setAdmissionDate(e.target.value)}
              className="min-h-[48px] rounded-xl border border-slate-300 px-3"
            />
            <div className="flex gap-2 sm:col-span-3">
              <Button type="submit" disabled={addMutation.isPending}>
                Save Admission
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or room…"
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-3"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="hospital">Hospital</option>
          <option value="respite">Respite</option>
          <option value="discharged">Discharged</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No service users found"
          description="Try clearing your search or filters, or admit a service user."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((su: any) => (
            <Link key={su.id} to={`/service-users/${su.id}`} className="block">
              <Card className="h-full transition-shadow hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                      <User className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">{su.full_name}</h2>
                      <p className="text-sm text-slate-600">{su.room_number || 'Room not assigned'}</p>
                    </div>
                  </div>
                  <StatusBadge tone={su.status === 'active' ? 'success' : su.status === 'hospital' ? 'warning' : 'neutral'}>
                    {su.status}
                  </StatusBadge>
                </div>
                <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <p>Key worker: {su.profiles?.full_name || 'Unassigned'}</p>
                  <p className="mt-1">Admitted: {su.admission_date}</p>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
