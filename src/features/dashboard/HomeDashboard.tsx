import {  useEffect, useState  } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Monitor, Moon, Sun } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { ORG_WIDE_ROLES } from '@/lib/permissions';
import { Card, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function HomeDashboard() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();
  const [scopeAll, setScopeAll] = useState(false);
  const [controlRoomDark, setControlRoomDark] = useState(false);
  const isOrgWide = profile ? ORG_WIDE_ROLES.includes(profile.role_id) : false;
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!selectedBuilding?.id) return;
    const channel = supabase
      .channel(`home:${selectedBuilding.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'handovers' }, () =>
        qc.invalidateQueries({ queryKey: ['home-summary'] }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'incidents' }, () =>
        qc.invalidateQueries({ queryKey: ['home-summary'] }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'medication_tasks' }, () =>
        qc.invalidateQueries({ queryKey: ['home-summary'] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedBuilding?.id, qc]);

  const { data: summary, isLoading } = useQuery({
    queryKey: ['home-summary', selectedBuilding?.id, scopeAll, profile?.role_id],
    enabled: Boolean(selectedBuilding?.id && profile),
    queryFn: async () => {
      const bFilter = scopeAll && isOrgWide ? null : selectedBuilding!.id;

      const suQuery = supabase.from('service_users').select('id', { count: 'exact', head: true }).eq('status', 'active');
      if (bFilter) suQuery.eq('building_id', bFilter);

      const medQuery = supabase.from('medication_tasks').select('id, planned_time, due_date, service_users(full_name), medication_protocols(medications(name))').eq('status', 'due').lte('due_date', today);
      if (bFilter) medQuery.eq('building_id', bFilter);

      const hoQuery = supabase.from('handovers').select('id, written_at, writer:written_by(full_name), receiver:expected_receiver_id(full_name), handover_acknowledgements(id)').order('written_at', { ascending: false }).limit(5);
      if (bFilter) hoQuery.eq('building_id', bFilter);

      const incQuery = supabase.from('incidents').select('id, incident_type, severity, occurred_at').gte('occurred_at', `${today}T00:00:00`);
      if (bFilter) incQuery.eq('building_id', bFilter);

      const unclosedQuery = supabase.from('shifts').select('id', { count: 'exact', head: true }).neq('status', 'closed');
      if (bFilter) unclosedQuery.eq('building_id', bFilter);

      const [suRes, medRes, hoRes, incRes, shiftRes] = await Promise.all([
        suQuery,
        medQuery,
        hoQuery,
        incQuery,
        unclosedQuery,
      ]);

      const nowHM = new Date().toTimeString().slice(0, 5);
      const overdueMeds = (medRes.data || []).filter((m: any) => m.due_date < today || m.planned_time.slice(0, 5) < nowHM);
      const unackedHandovers = (hoRes.data || []).filter((h: any) => !(h.handover_acknowledgements || []).length);

      return {
        serviceUsersCount: suRes.count || 0,
        medTasks: medRes.data || [],
        overdueCount: overdueMeds.length,
        handovers: hoRes.data || [],
        unackedHandovers,
        incidentsToday: incRes.data || [],
        activeShiftsCount: shiftRes.count || 0,
      };
    },
  });

  if (isLoading || !summary) return <LoadingSkeleton />;

  const attentionItems: Array<{ text: string; to: string; tone: 'danger' | 'warning' | 'info' }> = [];
  if (summary.overdueCount > 0) {
    attentionItems.push({ text: `${summary.overdueCount} medication overdue`, to: '/medication/tasks', tone: 'danger' });
  }
  if (summary.unackedHandovers.length > 0) {
    attentionItems.push({ text: `${summary.unackedHandovers.length} handover not accepted`, to: '/handover', tone: 'warning' });
  }
  if (summary.incidentsToday.length > 0) {
    attentionItems.push({ text: `${summary.incidentsToday.length} incident(s) today`, to: '/logs/incidents', tone: 'warning' });
  }

  return (
    <div className={`space-y-6 rounded-2xl ${controlRoomDark ? 'bg-slate-950 p-6 text-slate-100' : ''}`}>
      <PageHeader
        title={`${profile?.role_id.replace('_', ' ').toUpperCase()} Dashboard`}
        subtitle={scopeAll ? 'All-buildings organisation overview' : `Live operational view · ${selectedBuilding?.name}`}
        action={
          <div className="flex flex-wrap gap-2">
            {isOrgWide && (
              <button
                type="button"
                onClick={() => setScopeAll((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
              >
                <Monitor className="h-4 w-4" />
                {scopeAll ? 'Switch to Building View' : 'All Buildings View'}
              </button>
            )}
            {['head_of_operations', 'ceo'].includes(profile?.role_id || '') && (
              <button
                type="button"
                onClick={() => setControlRoomDark((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
              >
                {controlRoomDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                {controlRoomDark ? 'Light Mode' : 'Control Room Dark'}
              </button>
            )}
          </div>
        }
      />

      {/* Summary Strip */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900">
        <AlertCircle className="h-5 w-5 text-teal-700" />
        {attentionItems.length === 0 ? (
          <span className="text-sm font-medium text-slate-700">Nothing needs attention right now.</span>
        ) : (
          <div className="flex flex-wrap gap-3">
            {attentionItems.map((item) => (
              <Link key={item.text} to={item.to}>
                <StatusBadge tone={item.tone}>{item.text}</StatusBadge>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Headline Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className={controlRoomDark ? 'border-slate-800 bg-slate-900 text-white' : ''}>
          <p className="text-xs font-semibold uppercase text-slate-500">Active Service Users</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{summary.serviceUsersCount}</p>
          <Link to="/service-users" className="mt-2 inline-block text-xs font-semibold text-teal-600 hover:underline">
            View Directory →
          </Link>
        </Card>

        <Card className={controlRoomDark ? 'border-slate-800 bg-slate-900 text-white' : ''}>
          <p className="text-xs font-semibold uppercase text-slate-500">Medication Due / Overdue</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{summary.medTasks.length}</p>
          <Link to="/medication/tasks" className="mt-2 inline-block text-xs font-semibold text-teal-600 hover:underline">
            Open Medication Tasks →
          </Link>
        </Card>

        <Card className={controlRoomDark ? 'border-slate-800 bg-slate-900 text-white' : ''}>
          <p className="text-xs font-semibold uppercase text-slate-500">Active / Unclosed Shifts</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{summary.activeShiftsCount}</p>
          <Link to="/shifts" className="mt-2 inline-block text-xs font-semibold text-teal-600 hover:underline">
            Manage Shifts →
          </Link>
        </Card>

        <Card className={controlRoomDark ? 'border-slate-800 bg-slate-900 text-white' : ''}>
          <p className="text-xs font-semibold uppercase text-slate-500">Incidents Today</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{summary.incidentsToday.length}</p>
          <Link to="/logs/incidents" className="mt-2 inline-block text-xs font-semibold text-teal-600 hover:underline">
            Open Incident Log →
          </Link>
        </Card>
      </div>

      {/* Handover & Medication Action Cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className={controlRoomDark ? 'border-slate-800 bg-slate-900 text-white' : ''}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Recent Handovers</h2>
            <Link to="/handover" className="text-sm font-semibold text-teal-600 hover:underline">View All</Link>
          </div>
          {summary.handovers.length === 0 ? (
            <p className="text-sm text-slate-500">No handovers in the last 7 days.</p>
          ) : (
            <div className="space-y-2">
              {summary.handovers.map((h: any) => {
                const acked = (h.handover_acknowledgements || []).length > 0;
                return (
                  <div key={h.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
                    <div>
                      <p className="font-semibold">{h.writer?.full_name} → {h.receiver?.full_name || 'Incoming'}</p>
                      <p className="text-xs text-slate-500">{new Date(h.written_at).toLocaleString('en-GB')}</p>
                    </div>
                    <StatusBadge tone={acked ? 'success' : 'warning'}>{acked ? 'Accepted' : 'Pending'}</StatusBadge>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className={controlRoomDark ? 'border-slate-800 bg-slate-900 text-white' : ''}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Medication Tasks Due</h2>
            <Link to="/medication/tasks" className="text-sm font-semibold text-teal-600 hover:underline">View All</Link>
          </div>
          {summary.medTasks.length === 0 ? (
            <p className="text-sm text-slate-500">No medication tasks due right now.</p>
          ) : (
            <div className="space-y-2">
              {summary.medTasks.slice(0, 5).map((m: any) => (
                <div key={m.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
                  <div>
                    <p className="font-semibold">{m.service_users?.full_name}</p>
                    <p className="text-xs text-slate-500">{m.medication_protocols?.medications?.name} · {m.planned_time.slice(0, 5)}</p>
                  </div>
                  <Link to="/medication/tasks" className="text-xs font-semibold text-teal-700 hover:underline">Record →</Link>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
