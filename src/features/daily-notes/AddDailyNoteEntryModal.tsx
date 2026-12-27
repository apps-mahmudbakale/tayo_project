import {  useEffect, useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mic, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useDraft } from '@/hooks/useDraft';
import {
  CONCERN_OPTIONS,
  FOLLOW_UP_OPTIONS,
  INCIDENT_FORM_OPTIONS,
  MANAGER_NOTIFIED_OPTIONS,
  hasTimeOverlap,
  hoursBetween,
  validateDailyEntry,
} from '@/lib/validation';
import { enqueueOfflineItem } from '@/lib/offlineStore';
import { Button } from '@/components/ui/primitives';

export function AddDailyNoteEntryModal({
  open,
  onClose,
  serviceUserId,
  noteDate,
  shiftId,
  existingEntries,
}: {
  open: boolean;
  onClose: () => void;
  serviceUserId: string;
  noteDate: string;
  shiftId: string | null;
  existingEntries: Array<{ start_time: string; end_time: string; voided?: boolean }>;
}) {
  const { profile, selectedBuilding, setIsEditingForm } = useAuth();
  const qc = useQueryClient();

  const [activityTypeId, setActivityTypeId] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [activityText, setActivityText] = useState('');
  const [outcomeText, setOutcomeText] = useState('');
  const [concerns, setConcerns] = useState('');
  const [incidentFormCompleted, setIncidentFormCompleted] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [managerNotified, setManagerNotified] = useState('');
  const [actionNotes, setActionNotes] = useState('');
  const [overlapReason, setOverlapReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setIsEditingForm(open);
    return () => setIsEditingForm(false);
  }, [open, setIsEditingForm]);

  useDraft(
    `daily_entry:${serviceUserId}:${noteDate}`,
    profile?.id,
    selectedBuilding?.id,
    {
      activityTypeId,
      startTime,
      endTime,
      activityText,
      outcomeText,
      concerns,
      incidentFormCompleted,
      followUp,
      managerNotified,
      actionNotes,
    },
    open,
  );

  const { data: activityTypes = [] } = useQuery({
    queryKey: ['activity-types', profile?.organisation_id],
    enabled: open && Boolean(profile?.organisation_id),
    queryFn: async () => {
      const { data } = await supabase
        .from('activity_types')
        .select('*')
        .eq('organisation_id', profile!.organisation_id)
        .eq('active', true)
        .order('sort_order');
      return data || [];
    },
  });

  const { data: templates = [] } = useQuery({
    queryKey: ['activity-templates', profile?.organisation_id],
    enabled: open && Boolean(profile?.organisation_id),
    queryFn: async () => {
      const { data } = await supabase
        .from('activity_templates')
        .select('*')
        .eq('organisation_id', profile!.organisation_id)
        .eq('active', true);
      return data || [];
    },
  });

  const calculatedHours = hoursBetween(startTime, endTime);
  const overlaps = startTime && endTime ? hasTimeOverlap(startTime, endTime, existingEntries) : false;

  const saveMutation = useMutation({
    mutationFn: async () => {
      const selectedType = activityTypes.find((t: any) => t.id === activityTypeId);
      const problems = validateDailyEntry({
        activityTypeId,
        activityTypeName: selectedType?.name,
        startTime,
        endTime,
        activityText,
        outcomeText,
        concerns,
        incidentFormCompleted,
        followUp,
        managerNotified,
        actionNotes,
      });
      if (problems.length > 0) {
        throw new Error(problems[0]);
      }
      if (overlaps && !overlapReason.trim()) {
        throw new Error('This time overlaps another entry. Provide a reason to save.');
      }
      if (!shiftId) {
        throw new Error('Entries can only be added during your active shift.');
      }

      if (!navigator.onLine) {
        await enqueueOfflineItem(
          {
            id: crypto.randomUUID(),
            idempotencyKey: crypto.randomUUID(),
            entityType: 'daily_note_entry',
            clientEventTime: new Date().toISOString(),
            status: 'waiting',
            payload: {
              p_building_id: selectedBuilding!.id,
              p_service_user_id: serviceUserId,
              p_note_date: noteDate,
              p_shift_id: shiftId,
              p_activity_type_id: activityTypeId,
              p_appointment_id: null,
              p_start_time: startTime,
              p_end_time: endTime,
              p_activity_text: activityText.trim(),
              p_outcome_text: outcomeText.trim(),
              p_concerns: concerns,
              p_incident_form_completed: incidentFormCompleted,
              p_follow_up: followUp,
              p_manager_notified: managerNotified || 'Not Applicable',
              p_action_notes: actionNotes.trim() || null,
              p_overlap_reason: overlapReason.trim() || null,
            },
          },
          profile!.id,
        );
        return;
      }

      const { error: rpcErr } = await supabase.rpc('rpc_add_daily_note_entry', {
        p_building_id: selectedBuilding!.id,
        p_service_user_id: serviceUserId,
        p_note_date: noteDate,
        p_shift_id: shiftId,
        p_activity_type_id: activityTypeId,
        p_appointment_id: null,
        p_start_time: startTime,
        p_end_time: endTime,
        p_activity_text: activityText.trim(),
        p_outcome_text: outcomeText.trim(),
        p_concerns: concerns,
        p_incident_form_completed: incidentFormCompleted,
        p_follow_up: followUp,
        p_manager_notified: managerNotified || 'Not Applicable',
        p_action_notes: actionNotes.trim() || null,
        p_overlap_reason: overlapReason.trim() || null,
      });
      if (rpcErr) throw rpcErr;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['daily-note-day', serviceUserId, noteDate] });
      onClose();
    },
    onError: (err: any) => {
      setError(err?.message || 'Could not save entry.');
    },
  });

  function startVoiceInput(setter: React.Dispatch<React.SetStateAction<string>>) {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Voice-to-text is not supported in this browser.');
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = 'en-GB';
    rec.onresult = (e: any) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) setter((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.start();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-entry-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="add-entry-title" className="text-xl font-bold text-slate-900">
            Add Daily Note Entry
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-red-700 hover:bg-red-50"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">Staff</label>
            <input
              type="text"
              readOnly
              value={profile?.full_name || ''}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-100 px-3 text-slate-700"
            />
          </div>

          <div>
            <label htmlFor="act-type" className="mb-1 block text-sm font-semibold text-slate-700">
              Activity Type * (Medication must be recorded in eMAR / Medication Tasks)
            </label>
            <select
              id="act-type"
              value={activityTypeId}
              onChange={(e) => setActivityTypeId(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
            >
              <option value="">Choose an activity type…</option>
              {activityTypes.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="start-t" className="mb-1 block text-sm font-semibold text-slate-700">Start Time *</label>
              <input
                id="start-t"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
              />
            </div>
            <div>
              <label htmlFor="end-t" className="mb-1 block text-sm font-semibold text-slate-700">End Time *</label>
              <input
                id="end-t"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">Hours Spent</label>
              <input
                type="text"
                readOnly
                value={calculatedHours !== null ? `${calculatedHours.toFixed(2)} hrs` : '—'}
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-100 px-3 font-semibold"
              />
            </div>
          </div>

          {overlaps && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
              <p className="text-sm font-semibold text-amber-900">Time overlaps with an existing entry.</p>
              <input
                type="text"
                value={overlapReason}
                onChange={(e) => setOverlapReason(e.target.value)}
                placeholder="Reason for overlapping time…"
                className="mt-2 min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm"
              />
            </div>
          )}

          {templates.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Quick Templates</p>
              <div className="flex flex-wrap gap-2">
                {templates.map((tpl: any) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setActivityText((prev) => (prev ? `${prev} ${tpl.suggested_text}` : tpl.suggested_text))}
                    className="rounded-full border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                  >
                    + {tpl.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="act-text" className="text-sm font-semibold text-slate-700">
                Activity / Support Provided *
              </label>
              <button
                type="button"
                onClick={() => startVoiceInput(setActivityText)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
              >
                <Mic className="h-4 w-4" /> Voice-to-text
              </button>
            </div>
            <textarea
              id="act-text"
              rows={3}
              value={activityText}
              onChange={(e) => setActivityText(e.target.value)}
              placeholder="What did the person do, and what support did you give?"
              className="w-full rounded-xl border border-slate-300 p-3"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="out-text" className="text-sm font-semibold text-slate-700">
                Outcome / Response *
              </label>
              <button
                type="button"
                onClick={() => startVoiceInput(setOutcomeText)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
              >
                <Mic className="h-4 w-4" /> Voice-to-text
              </button>
            </div>
            <textarea
              id="out-text"
              rows={3}
              value={outcomeText}
              onChange={(e) => setOutcomeText(e.target.value)}
              placeholder="How did the person respond, and what changed?"
              className="w-full rounded-xl border border-slate-300 p-3"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="concerns" className="mb-1 block text-sm font-semibold text-slate-700">Concerns *</label>
              <select
                id="concerns"
                value={concerns}
                onChange={(e) => setConcerns(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
              >
                <option value="">Select concern level…</option>
                {CONCERN_OPTIONS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inc-form" className="mb-1 block text-sm font-semibold text-slate-700">Incident Form Completed *</label>
              <select
                id="inc-form"
                value={incidentFormCompleted}
                onChange={(e) => setIncidentFormCompleted(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
              >
                <option value="">Select…</option>
                {INCIDENT_FORM_OPTIONS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="follow-up" className="mb-1 block text-sm font-semibold text-slate-700">Follow-up Required *</label>
              <select
                id="follow-up"
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
              >
                <option value="">Select…</option>
                {FOLLOW_UP_OPTIONS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mgr-notified" className="mb-1 block text-sm font-semibold text-slate-700">Manager Notified</label>
              <select
                id="mgr-notified"
                value={managerNotified}
                onChange={(e) => setManagerNotified(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3"
              >
                <option value="">Select…</option>
                {MANAGER_NOTIFIED_OPTIONS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="action-notes" className="mb-1 block text-sm font-semibold text-slate-700">
              Action / Notes (required if concern or follow-up)
            </label>
            <textarea
              id="action-notes"
              rows={2}
              value={actionNotes}
              onChange={(e) => setActionNotes(e.target.value)}
              placeholder="What has been done, and what happens next?"
              className="w-full rounded-xl border border-slate-300 p-3"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose} className="flex-1">
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending} className="flex-1">
              {saveMutation.isPending ? 'Saving…' : 'Save Entry'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
