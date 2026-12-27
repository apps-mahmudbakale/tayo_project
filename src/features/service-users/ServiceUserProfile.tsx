import {  useState  } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

const TABS = [
  'Overview',
  'Daily Notes',
  'Medication',
  'Events',
  'Appointments',
  'Incidents',
  'Documents',
] as const;

export function ServiceUserProfile() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');

  const { data: su, isLoading } = useQuery({
    queryKey: ['service-user', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await supabase
        .from('service_users')
        .select('*, profiles:key_worker_id(full_name), service_user_contacts(*), care_profiles(*)')
        .eq('id', id!)
        .single();
      return data;
    },
  });

  const { data: dailyNotes = [] } = useQuery({
    queryKey: ['su-daily-notes', id],
    enabled: Boolean(id && tab === 'Daily Notes'),
    queryFn: async () => {
      const { data } = await supabase
        .from('daily_notes')
        .select('*')
        .eq('service_user_id', id!)
        .order('note_date', { ascending: false })
        .limit(30);
      return data || [];
    },
  });

  const { data: protocols = [] } = useQuery({
    queryKey: ['su-meds', id],
    enabled: Boolean(id && tab === 'Medication'),
    queryFn: async () => {
      const { data } = await supabase
        .from('medication_protocols')
        .select('*, medications(name, strength, form, is_controlled_drug)')
        .eq('service_user_id', id!)
        .eq('active', true);
      return data || [];
    },
  });

  const { data: events = [] } = useQuery({
    queryKey: ['su-events', id],
    enabled: Boolean(id && tab === 'Events'),
    queryFn: async () => {
      const { data } = await supabase
        .from('service_user_events')
        .select('*, profiles:recorded_by(full_name)')
        .eq('service_user_id', id!)
        .order('occurred_at', { ascending: false });
      return data || [];
    },
  });

  const { data: appointments = [] } = useQuery({
    queryKey: ['su-appointments', id],
    enabled: Boolean(id && tab === 'Appointments'),
    queryFn: async () => {
      const { data } = await supabase
        .from('appointments')
        .select('*')
        .eq('service_user_id', id!)
        .order('starts_at', { ascending: false });
      return data || [];
    },
  });

  const { data: incidents = [] } = useQuery({
    queryKey: ['su-incidents', id],
    enabled: Boolean(id && tab === 'Incidents'),
    queryFn: async () => {
      const { data } = await supabase
        .from('incidents')
        .select('*')
        .eq('service_user_id', id!)
        .order('occurred_at', { ascending: false });
      return data || [];
    },
  });

  if (isLoading) return <LoadingSkeleton />;
  if (!su) return <Card>Service user not found.</Card>;

  const careProfile = Array.isArray(su.care_profiles) ? su.care_profiles[0] : su.care_profiles;

  return (
    <div className="space-y-6">
      <div>
        <Link to="/service-users" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Service Users
        </Link>
        <PageHeader
          title={su.full_name}
          subtitle={`Room: ${su.room_number || 'Unassigned'} · Key worker: ${su.profiles?.full_name || 'Unassigned'} · Admitted ${su.admission_date}`}
          action={<StatusBadge tone={su.status === 'active' ? 'success' : 'warning'}>{su.status}</StatusBadge>}
        />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold ${
              tab === t ? 'bg-teal-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <h2 className="mb-3 text-lg font-bold">Personal & Clinical Information</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Preferred Name</dt><dd className="font-medium">{su.preferred_name || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Date of Birth</dt><dd className="font-medium">{su.date_of_birth || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">NHS Number</dt><dd className="font-medium">{su.nhs_number || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Allergies</dt><dd className="font-semibold text-red-700">{su.allergies || 'None recorded'}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Dietary Needs</dt><dd className="font-medium">{su.dietary_needs || 'Standard'}</dd></div>
            </dl>
            {careProfile && (
              <div className="mt-4 border-t border-slate-200 pt-3 text-sm">
                <p className="font-semibold text-slate-800">Support Summary</p>
                <p className="mt-1 text-slate-600">{careProfile.support_plan_summary || 'No summary recorded.'}</p>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-lg font-bold">Emergency & Next of Kin Contacts</h2>
            {(su.service_user_contacts || []).length === 0 ? (
              <p className="text-sm text-slate-600">No contacts recorded.</p>
            ) : (
              <div className="space-y-3">
                {su.service_user_contacts.map((c: any) => (
                  <div key={c.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                    <p className="font-semibold">{c.name} ({c.relationship})</p>
                    <p className="text-slate-600">{c.phone} {c.email ? `· ${c.email}` : ''}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'Daily Notes' && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Daily Notes History</h2>
            <Link to={`/daily-notes/${su.id}/${new Date().toISOString().slice(0, 10)}`} className="text-sm font-semibold text-teal-700 hover:underline">
              Open Today&apos;s Note →
            </Link>
          </div>
          {dailyNotes.length === 0 ? (
            <p className="text-sm text-slate-600">No daily notes recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {dailyNotes.map((n: any) => (
                <Link key={n.id} to={`/daily-notes/${su.id}/${n.note_date}`} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
                  <span className="font-semibold">{n.note_date}</span>
                  <StatusBadge tone={n.reviewed_at ? 'success' : 'warning'}>
                    {n.reviewed_at ? 'Reviewed' : 'Not reviewed'}
                  </StatusBadge>
                </Link>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'Medication' && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">Active Medication Protocols</h2>
          {protocols.length === 0 ? (
            <p className="text-sm text-slate-600">No active medication protocols.</p>
          ) : (
            <div className="space-y-2">
              {protocols.map((p: any) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold">
                      {p.medications?.name} {p.medications?.strength} ({p.medications?.form})
                    </p>
                    <p className="text-xs text-slate-600">
                      {p.schedule_type.toUpperCase()} · Dose: {p.dose} · Route: {p.route} · Prescriber: {p.prescriber_name}
                    </p>
                  </div>
                  {p.medications?.is_controlled_drug && <StatusBadge tone="danger">Controlled</StatusBadge>}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'Events' && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">Events Timeline</h2>
          {events.length === 0 ? (
            <p className="text-sm text-slate-600">No events logged.</p>
          ) : (
            <div className="space-y-2">
              {events.map((ev: any) => (
                <div key={ev.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="font-semibold">{ev.event_type}</span>
                    <span className="text-xs text-slate-500">{new Date(ev.occurred_at).toLocaleString('en-GB')}</span>
                  </div>
                  <p className="mt-1 text-slate-700">{ev.summary}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'Appointments' && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">Appointments</h2>
          {appointments.length === 0 ? (
            <p className="text-sm text-slate-600">No appointments scheduled.</p>
          ) : (
            <div className="space-y-2">
              {appointments.map((a: any) => (
                <div key={a.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
                  <div>
                    <p className="font-semibold">{a.title}</p>
                    <p className="text-xs text-slate-600">{new Date(a.starts_at).toLocaleString('en-GB')} · {a.location || 'TBC'}</p>
                  </div>
                  <StatusBadge tone={a.status === 'attended' ? 'success' : a.status === 'missed' ? 'danger' : 'info'}>
                    {a.status}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'Incidents' && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">Incidents</h2>
          {incidents.length === 0 ? (
            <p className="text-sm text-slate-600">No incidents recorded.</p>
          ) : (
            <div className="space-y-2">
              {incidents.map((inc: any) => (
                <div key={inc.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="font-semibold">{inc.incident_type}</span>
                    <StatusBadge tone={inc.severity === 'critical' || inc.severity === 'high' ? 'danger' : 'warning'}>{inc.severity}</StatusBadge>
                  </div>
                  <p className="mt-1 text-slate-700">{inc.description}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'Documents' && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">Documents</h2>
          <p className="text-sm text-slate-600">Documents attached to daily notes, care plans, and appointments appear here via signed Supabase Storage URLs.</p>
        </Card>
      )}
    </div>
  );
}
