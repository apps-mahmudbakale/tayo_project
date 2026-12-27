import {  useState  } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function DailyNotesList() {
  const { selectedBuilding } = useAuth();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reviewFilter, setReviewFilter] = useState<'all' | 'unreviewed' | 'reviewed'>('all');

  const { data: notes = [], isLoading } = useQuery({
    queryKey: ['daily-notes-list', selectedBuilding?.id, date],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('daily_notes')
        .select('*, service_users(id, full_name), daily_note_entries(hours, voided)')
        .eq('building_id', selectedBuilding!.id)
        .eq('note_date', date)
        .eq('voided', false);
      if (error) throw error;
      return (data || [])
        .map((n: any) => {
          const activeEntries = (n.daily_note_entries || []).filter((e: any) => !e.voided);
          const totalHours = activeEntries.reduce((sum: number, e: any) => sum + Number(e.hours || 0), 0);
          return {
            id: n.id,
            serviceUserId: n.service_user_id,
            serviceUserName: n.service_users?.full_name || 'Unknown',
            date: n.note_date,
            entryCount: activeEntries.length,
            hours: Math.round(totalHours * 100) / 100,
            reviewed: Boolean(n.reviewed_at),
          };
        })
        .sort((a: any, b: any) => Number(a.reviewed) - Number(b.reviewed));
    },
  });

  const { data: serviceUsers = [] } = useQuery({
    queryKey: ['su-quick-list', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('service_users')
        .select('id, full_name')
        .eq('building_id', selectedBuilding!.id)
        .eq('status', 'active')
        .order('full_name');
      return data || [];
    },
  });

  const filtered = notes.filter((n: any) => {
    if (reviewFilter === 'unreviewed') return !n.reviewed;
    if (reviewFilter === 'reviewed') return n.reviewed;
    return true;
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Notes"
        subtitle={`Day notes for ${selectedBuilding?.name} · Unreviewed notes appear first`}
      />

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Select date"
          className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-3"
        />
        <select
          value={reviewFilter}
          onChange={(e) => setReviewFilter(e.target.value as any)}
          aria-label="Filter by review status"
          className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-3"
        >
          <option value="all">All review statuses</option>
          <option value="unreviewed">Not reviewed</option>
          <option value="reviewed">Reviewed</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No daily notes for this date"
          description="Select a service user below to create the first entry for this date."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Daily Note</th>
                <th className="px-4 py-3">Entries</th>
                <th className="px-4 py-3">Hours Logged</th>
                <th className="px-4 py-3">Review Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((n: any) => (
                <tr key={n.id} className="hover:bg-slate-50">
                  <td className="px-4 py-4 font-semibold text-teal-800">
                    <Link to={`/daily-notes/${n.serviceUserId}/${n.date}`} className="hover:underline">
                      {n.date} – {n.serviceUserName}
                    </Link>
                  </td>
                  <td className="px-4 py-4">{n.entryCount}</td>
                  <td className="px-4 py-4 tabular-nums">{n.hours.toFixed(2)} hrs</td>
                  <td className="px-4 py-4">
                    <StatusBadge tone={n.reviewed ? 'success' : 'warning'}>
                      {n.reviewed ? 'Reviewed' : 'Not reviewed'}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {serviceUsers.length > 0 && (
        <Card>
          <h2 className="mb-3 text-base font-bold">Open or Start a Daily Note for {date}</h2>
          <div className="flex flex-wrap gap-2">
            {serviceUsers.map((su: any) => (
              <Link
                key={su.id}
                to={`/daily-notes/${su.id}/${date}`}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                {su.full_name}
              </Link>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
