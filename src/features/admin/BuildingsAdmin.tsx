import {  useState  } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, ShieldAlert, Tablet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function BuildingsAdmin() {
  const { profile, selectedBuilding } = useAuth();
  const qc = useQueryClient();

  const [deviceCode, setDeviceCode] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('');
  const [fallbackUserId, setFallbackUserId] = useState('');
  const [fallbackHours, setFallbackHours] = useState(4);
  const [fallbackReason, setFallbackReason] = useState('');

  const { data: buildings = [], isLoading: loadingBld } = useQuery({
    queryKey: ['admin-buildings', profile?.organisation_id],
    queryFn: async () => {
      const { data } = await supabase
        .from('buildings')
        .select('*')
        .eq('organisation_id', profile!.organisation_id)
        .order('name');
      return data || [];
    },
  });

  const { data: devices = [] } = useQuery({
    queryKey: ['admin-devices', selectedBuilding?.id],
    enabled: Boolean(selectedBuilding?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('devices')
        .select('*')
        .eq('building_id', selectedBuilding!.id)
        .order('created_at', { ascending: false });
      return data || [];
    },
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['admin-staff', profile?.organisation_id],
    queryFn: async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, username, locked_until')
        .eq('organisation_id', profile!.organisation_id)
        .order('full_name');
      return data || [];
    },
  });

  const registerDevice = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('devices').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        device_code: deviceCode.trim(),
        label: deviceLabel.trim(),
        kind: 'company_tablet',
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setDeviceCode('');
      setDeviceLabel('');
      qc.invalidateQueries({ queryKey: ['admin-devices'] });
    },
  });

  const authoriseFallback = useMutation({
    mutationFn: async () => {
      const validFrom = new Date();
      const validUntil = new Date(validFrom.getTime() + fallbackHours * 3600000);
      const { error } = await supabase.from('fallback_authorisations').insert({
        organisation_id: profile!.organisation_id,
        building_id: selectedBuilding!.id,
        user_id: fallbackUserId,
        authorised_by: profile!.id,
        reason: fallbackReason.trim(),
        valid_from: validFrom.toISOString(),
        valid_until: validUntil.toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setFallbackReason('');
      setFallbackUserId('');
    },
  });

  const unlockAccount = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase
        .from('profiles')
        .update({ failed_attempts: 0, locked_until: null })
        .eq('id', userId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-staff'] }),
  });

  if (loadingBld) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Buildings, Devices & Fallback Access"
        subtitle="Manage geofences, registered company tablets, locked accounts, and time-limited fallback authorisations."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <MapPin className="h-5 w-5 text-teal-700" /> Registered Buildings
          </h2>
          <div className="space-y-3">
            {buildings.map((b: any) => (
              <div key={b.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{b.name}</span>
                  <StatusBadge tone={b.active ? 'success' : 'neutral'}>
                    {b.active ? 'Active' : 'Inactive'}
                  </StatusBadge>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Geofence: {b.geo_lat.toFixed(4)}, {b.geo_lng.toFixed(4)} · Radius {b.geo_radius_m}m (tolerance {b.accuracy_tolerance_m}m)
                </p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <Tablet className="h-5 w-5 text-teal-700" /> Devices in {selectedBuilding?.name}
          </h2>
          <div className="mb-4 space-y-2">
            {devices.map((d: any) => (
              <div key={d.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                <div>
                  <p className="font-semibold">{d.label}</p>
                  <p className="text-xs text-slate-600">
                    Code: <code className="font-mono">{d.device_code}</code> · {d.kind}
                  </p>
                </div>
                <StatusBadge tone={d.active ? 'success' : 'danger'}>
                  {d.active ? 'Registered' : 'Disabled'}
                </StatusBadge>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              registerDevice.mutate();
            }}
            className="space-y-3 border-t border-slate-200 pt-4"
          >
            <h3 className="text-sm font-semibold text-slate-800">Register New Tablet</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={deviceCode}
                onChange={(e) => setDeviceCode(e.target.value)}
                placeholder="Device code (e.g. TABLET-GB-02)"
                required
                className="min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
              />
              <input
                type="text"
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="Label (e.g. Lounge Tablet)"
                required
                className="min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <Button type="submit" disabled={registerDevice.isPending}>
              Register Tablet
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <ShieldAlert className="h-5 w-5 text-amber-700" /> Time-Limited Fallback Device Authorisation
          </h2>
          <p className="mb-4 text-sm text-slate-600">
            Only authorise a personal device if a company tablet has failed. All records created are flagged to management.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              authoriseFallback.mutate();
            }}
            className="space-y-3"
          >
            <select
              value={fallbackUserId}
              onChange={(e) => setFallbackUserId(e.target.value)}
              required
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
            >
              <option value="">Select staff member…</option>
              {staff.map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.username})
                </option>
              ))}
            </select>
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                value={fallbackHours}
                onChange={(e) => setFallbackHours(Number(e.target.value))}
                className="min-h-[48px] rounded-xl border border-slate-300 px-3 text-base"
              >
                <option value={2}>Valid for 2 hours</option>
                <option value={4}>Valid for 4 hours</option>
                <option value={8}>Valid for 8 hours</option>
                <option value={12}>Valid for 12 hours</option>
              </select>
              <input
                type="text"
                value={fallbackReason}
                onChange={(e) => setFallbackReason(e.target.value)}
                placeholder="Reason (e.g. Tablet screen cracked)"
                required
                className="min-h-[48px] rounded-xl border border-slate-300 px-3 text-base"
              />
            </div>
            <Button type="submit" variant="danger" disabled={authoriseFallback.isPending}>
              Authorise Fallback Access
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-bold">Locked Staff Accounts</h2>
          {staff.filter((s: any) => s.locked_until && new Date(s.locked_until) > new Date()).length === 0 ? (
            <p className="text-sm text-slate-600">No staff accounts are currently locked.</p>
          ) : (
            <div className="space-y-2">
              {staff
                .filter((s: any) => s.locked_until && new Date(s.locked_until) > new Date())
                .map((s: any) => (
                  <div key={s.id} className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-3">
                    <div>
                      <p className="font-semibold text-red-900">{s.full_name}</p>
                      <p className="text-xs text-red-700">Locked until {new Date(s.locked_until).toLocaleTimeString('en-GB')}</p>
                    </div>
                    <Button size="sm" onClick={() => unlockAccount.mutate(s.id)}>
                      Unlock
                    </Button>
                  </div>
                ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
