import {  useState  } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { canPerform } from '@/lib/permissions';
import { Button, Card, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';
import { AddDailyNoteEntryModal } from './AddDailyNoteEntryModal';

export function DailyNoteDay() {
  const { sid, date } = useParams<{ sid: string; date: string }>();
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();

  const [addOpen, setAddOpen] = useState(false);
  const [filterLateEdited, setFilterLateEdited] = useState(false);
  const [reviewComment, setReviewComment] = useState('');

  const canReview = profile ? canPerform(profile.role_id, 'daily_notes.review') : false;
  const canVoid = profile ? canPerform(profile.role_id, 'daily_notes.void') : false;

  const { data: currentShift } = useQuery({
    queryKey: ['current-shift', profile?.id, selectedBuilding?.id],
    enabled: Boolean(profile?.id && selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('shifts')
        .select('id')
        .eq('user_id', profile!.id)
        .eq('building_id', selectedBuilding!.id)
        .eq('status', 'active')
        .maybeSingle();
      return data;
    },
  });

  const { data, isLoading } = useQuery({
    queryKey: ['daily-note-day', sid, date],
    enabled: Boolean(sid && date),
    queryFn: async () => {
      const { data: su } = await supabase.from('service_users').select('id, full_name').eq('id', sid!).single();
      const { data: note } = await supabase
        .from('daily_notes')
        .select('*, profiles:reviewed_by(full_name)')
        .eq('service_user_id', sid!)
        .eq('note_date', date!)
        .maybeSingle();

      const entries = note
        ? (
            await supabase
              .from('daily_note_entries')
              .select('*, profiles:recorded_by(full_name), activity_types(name)')
              .eq('day_note_id', note.id)
              .order('start_time')
          ).data || []
        : [];

      return { su, note, entries };
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      if (!data?.note) return;
      const { error } = await supabase
        .from('daily_notes')
        .update({
          reviewed_by: profile!.id,
          reviewed_at: new Date().toISOString(),
          review_comment: reviewComment.trim() || 'Reviewed',
        })
        .eq('id', data.note.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['daily-note-day', sid, date] }),
  });

  const voidEntryMutation = useMutation({
    mutationFn: async ({ entryId, reason }: { entryId: string; reason: string }) => {
      const { error } = await supabase
        .from('daily_note_entries')
        .update({
          voided: true,
          void_reason: reason,
          voided_by: profile!.id,
          voided_at: new Date().toISOString(),
        })
        .eq('id', entryId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['daily-note-day', sid, date] }),
  });

  function exportCsv() {
    if (!data?.entries?.length) return;
    const headers = ['Start', 'End', 'Hours', 'Activity', 'Staff', 'Outcome', 'Concerns', 'Late', 'Voided'];
    const rows = data.entries.map((e: any) => [
      e.start_time,
      e.end_time,
      e.hours,
      e.activity_types?.name || '',
      e.profiles?.full_name || '',
      `"${String(e.outcome_text || '').replace(/"/g, '""')}"`,
      e.concerns,
      e.is_late_entry ? 'Yes' : 'No',
      e.voided ? `Voided: ${e.void_reason}` : 'No',
    ]);
    const csv = [headers.join(','), ...rows.map((r: any[]) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-note-${date}-${data.su?.full_name || sid}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (isLoading) return <LoadingSkeleton />;

  const entries = (data?.entries || []).filter((e: any) =>
    filterLateEdited ? e.is_late_entry || Boolean(e.edited_at) : true,
  );
  const activeEntries = (data?.entries || []).filter((e: any) => !e.voided);
  const totalHours = activeEntries.reduce((sum: number, e: any) => sum + Number(e.hours || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <Link to="/daily-notes" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Daily Notes
        </Link>
        <PageHeader
          title={`${date} – ${data?.su?.full_name || 'Service User'}`}
          subtitle={`${selectedBuilding?.name} · ${activeEntries.length} entries · ${totalHours.toFixed(2)} hours logged`}
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={exportCsv} disabled={!data?.entries?.length}>
                <Download className="h-4 w-4" /> Export CSV
              </Button>
              <Button onClick={() => setAddOpen(true)} disabled={!currentShift}>
                <Plus className="h-5 w-5" /> Add Entry
              </Button>
            </div>
          }
        />
      </div>

      {!currentShift && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You must have an active shift in {selectedBuilding?.name} to add new daily note entries.
        </div>
      )}

      {data?.note && (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-800">
              {data.note.reviewed_at
                ? `Reviewed by ${data.note.profiles?.full_name || 'Manager'} at ${new Date(data.note.reviewed_at).toLocaleString('en-GB')}`
                : 'This daily note has not been reviewed yet.'}
            </p>
            {data.note.review_comment && <p className="text-xs text-slate-600">Comment: {data.note.review_comment}</p>}
          </div>
          {canReview && !data.note.reviewed_at && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Review comment…"
                className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
              />
              <Button onClick={() => reviewMutation.mutate()}>Mark as Reviewed</Button>
            </div>
          )}
        </Card>
      )}

      <div className="flex items-center gap-2">
        <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={filterLateEdited}
            onChange={(e) => setFilterLateEdited(e.target.checked)}
            className="h-4 w-4"
          />
          Show only late or edited entries
        </label>
      </div>

      <div className="space-y-4">
        {entries.map((e: any) => (
          <Card key={e.id} className={e.voided ? 'bg-slate-100 opacity-75' : ''}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-slate-900">
                    {e.start_time.slice(0, 5)} – {e.end_time.slice(0, 5)} ({Number(e.hours).toFixed(2)} hrs)
                  </span>
                  <StatusBadge tone="info">{e.activity_types?.name}</StatusBadge>
                  {e.is_late_entry && <StatusBadge tone="warning">Late entry</StatusBadge>}
                  {e.edited_at && <StatusBadge tone="neutral">Edited</StatusBadge>}
                  {e.voided && <StatusBadge tone="danger">Voided: {e.void_reason}</StatusBadge>}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Recorded {new Date(e.recorded_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} by {e.profiles?.full_name}
                </p>
              </div>
              {canVoid && !e.voided && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    const reason = window.prompt('Enter reason for voiding this entry:');
                    if (reason?.trim()) voidEntryMutation.mutate({ entryId: e.id, reason: reason.trim() });
                  }}
                >
                  Void Entry
                </Button>
              )}
            </div>

            <div className="mt-3 space-y-2 text-sm text-slate-800">
              <p><span className="font-semibold">Activity:</span> {e.activity_text}</p>
              <p><span className="font-semibold">Outcome:</span> {e.outcome_text}</p>
              <p>
                <span className="font-semibold">Concerns:</span> {e.concerns} ·{' '}
                <span className="font-semibold">Follow-up:</span> {e.follow_up}
              </p>
              {e.action_notes && <p><span className="font-semibold">Action/Notes:</span> {e.action_notes}</p>}
            </div>
          </Card>
        ))}
      </div>

      {sid && date && (
        <AddDailyNoteEntryModal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          serviceUserId={sid}
          noteDate={date}
          shiftId={currentShift?.id || null}
          existingEntries={data?.entries || []}
        />
      )}
    </div>
  );
}
