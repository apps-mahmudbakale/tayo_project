import {  useState  } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function DailyBriefPage() {
  const { selectedBuilding } = useAuth();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [period, setPeriod] = useState<'daily_brief' | 'weekly' | 'monthly' | 'yearly'>('daily_brief');

  const { data: brief, isLoading } = useQuery({
    queryKey: ['daily-brief', selectedBuilding?.id, date, period],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const [notesRes, handoversRes, incidentsRes, medsRes, shiftsRes] = await Promise.all([
        supabase.from('daily_notes').select('id, reviewed_at, service_users(full_name)').eq('building_id', selectedBuilding!.id).eq('note_date', date),
        supabase.from('handovers').select('id, body, written_at, writer:written_by(full_name)').eq('building_id', selectedBuilding!.id).gte('written_at', `${date}T00:00:00`),
        supabase.from('incidents').select('id, incident_type, severity, is_safeguarding').eq('building_id', selectedBuilding!.id).gte('occurred_at', `${date}T00:00:00`),
        supabase.from('medication_administrations').select('id, outcome').eq('building_id', selectedBuilding!.id).gte('administered_at', `${date}T00:00:00`),
        supabase.from('shifts').select('id, status').eq('building_id', selectedBuilding!.id).gte('clocked_in_at', `${date}T00:00:00`),
      ]);

      return {
        notes: notesRes.data || [],
        handovers: handoversRes.data || [],
        incidents: incidentsRes.data || [],
        meds: medsRes.data || [],
        shifts: shiftsRes.data || [],
      };
    },
  });

  function exportBriefCsv() {
    if (!brief) return;
    const rows = [
      ['Metric', 'Actual Value', 'Type'],
      ['Daily Notes', String(brief.notes.length), 'Actual'],
      ['Handovers Submitted', String(brief.handovers.length), 'Actual'],
      ['Incidents Logged', String(brief.incidents.length), 'Actual'],
      ['Medication Administrations', String(brief.meds.length), 'Actual'],
      ['Shifts Recorded', String(brief.shifts.length), 'Actual'],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carehub-brief-${date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (isLoading || !brief) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Brief & Management Intelligence"
        subtitle={`Auto-generated operational summary for ${selectedBuilding?.name}. Original records remain the official source.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print / PDF
            </Button>
            <Button variant="outline" onClick={exportBriefCsv}>
              <Download className="h-4 w-4" /> Export Excel/CSV
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-3" />
        <select value={period} onChange={(e) => setPeriod(e.target.value as any)} className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-3">
          <option value="daily_brief">Daily Brief</option>
          <option value="weekly">Weekly Summary</option>
          <option value="monthly">Monthly Summary (with Projections)</option>
          <option value="yearly">Yearly Summary</option>
        </select>
        <StatusBadge tone="info">Auto-Generated Summary</StatusBadge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Daily Notes</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{brief.notes.length}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Handovers</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{brief.handovers.length}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Medication Doses Recorded</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{brief.meds.length}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Incidents</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{brief.incidents.length}</p>
        </Card>
      </div>

      <Card>
        <h2 className="mb-3 text-lg font-bold">Handover Digest</h2>
        {brief.handovers.length === 0 ? (
          <p className="text-sm text-slate-600">No handovers recorded for this date.</p>
        ) : (
          <div className="space-y-3">
            {brief.handovers.map((h: any) => (
              <div key={h.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <p className="font-semibold">{h.writer?.full_name} · {new Date(h.written_at).toLocaleTimeString('en-GB')}</p>
                <p className="mt-1 text-slate-700">{h.body}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
