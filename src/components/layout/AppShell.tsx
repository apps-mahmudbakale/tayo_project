import {  useEffect, useState  } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Bell, Clock, Home, LogOut, Menu, MessageSquare, WifiOff } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useInactivityLogout } from '@/hooks/useInactivityLogout';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { SideMenu } from './SideMenu';
import { Button } from '@/components/ui/primitives';

export function AppShell() {
  const {
    profile,
    buildings,
    selectedBuilding,
    selectBuilding,
    signOut,
    isEditingForm,
    isFallbackDevice,
  } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [elapsedLabel, setElapsedLabel] = useState('');

  const { warning, stayAwake } = useInactivityLogout({
    onLogout: signOut,
    paused: isEditingForm,
    enabled: Boolean(profile),
  });

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const { data: activeShift } = useQuery({
    queryKey: ['current-shift', profile?.id, selectedBuilding?.id],
    enabled: Boolean(profile?.id && selectedBuilding?.id && isSupabaseConfigured),
    queryFn: async () => {
      const { data } = await supabase
        .from('shifts')
        .select('*')
        .eq('user_id', profile!.id)
        .eq('building_id', selectedBuilding!.id)
        .neq('status', 'closed')
        .maybeSingle();
      return data;
    },
  });

  const { data: unreadAlerts = 0 } = useQuery({
    queryKey: ['unread-alerts-count', profile?.id],
    enabled: Boolean(profile?.id && isSupabaseConfigured),
    queryFn: async () => {
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', profile!.id)
        .is('read_at', null);
      return count || 0;
    },
  });

  useEffect(() => {
    if (!activeShift?.clocked_in_at) {
      setElapsedLabel('');
      return;
    }
    const update = () => {
      const mins = Math.max(0, Math.floor((Date.now() - new Date(activeShift.clocked_in_at).getTime()) / 60000));
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      setElapsedLabel(`${h}h ${String(m).padStart(2, '0')}m`);
    };
    update();
    const id = window.setInterval(update, 30000);
    return () => window.clearInterval(id);
  }, [activeShift?.clocked_in_at]);

  if (!profile) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      {!online && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-amber-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <WifiOff className="h-4 w-4" />
          Offline. Approved entries are encrypted on this tablet and will sync when connection returns.
        </div>
      )}

      {isFallbackDevice && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-semibold text-amber-900">
          Fallback personal device session active — all records are flagged and no data is retained locally after logout.
        </div>
      )}

      <header className="sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-3 py-2">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-teal-800 hover:bg-slate-100"
        >
          <Menu className="h-6 w-6" />
        </button>

        <Link to="/home" className="text-lg font-bold text-teal-800">
          CareHub Pro
        </Link>

        <div className="mx-auto flex items-center gap-2">
          <label className="sr-only" htmlFor="building-select">
            Building
          </label>
          <select
            id="building-select"
            value={selectedBuilding?.id || ''}
            onChange={(e) => selectBuilding(e.target.value)}
            className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-base font-medium text-slate-900"
          >
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <Link
          to="/shifts"
          aria-label={activeShift ? 'On shift, open shift details' : 'Not on shift'}
          className={`flex min-h-[48px] items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
            activeShift ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-800'
          }`}
        >
          <Clock className="h-4 w-4" />
          {activeShift ? `On shift · ${elapsedLabel}` : 'Not on shift'}
        </Link>

        <Link
          to="/notifications"
          aria-label="Notifications"
          className="relative flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
        >
          <Bell className="h-5 w-5" />
          {unreadAlerts > 0 && (
            <span className="absolute right-1.5 top-1.5 rounded-full bg-red-700 px-1.5 text-xs font-bold text-white">
              {unreadAlerts}
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={signOut}
          aria-label="Sign out"
          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </header>

      <div className="flex">
        <aside
          className="hidden w-16 flex-col items-center gap-4 border-r border-slate-200 bg-white py-4 md:flex"
          aria-label="Quick links"
        >
          <Link
            to="/home"
            aria-label="Home"
            className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
          >
            <Home className="h-6 w-6" />
          </Link>
          <Link
            to="/messages"
            aria-label="Messages"
            className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
          >
            <MessageSquare className="h-6 w-6" />
          </Link>
        </aside>

        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} role={profile.role_id} />

      {warning && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="idle-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 id="idle-title" className="text-xl font-bold text-slate-900">
              Are you still there?
            </h2>
            <p className="mt-2 text-slate-600">
              For security, CareHub Pro will sign you out in 60 seconds. Any unsaved form drafts are preserved.
            </p>
            <div className="mt-6 flex gap-3">
              <Button onClick={stayAwake} className="flex-1">
                Stay signed in
              </Button>
              <Button variant="outline" onClick={signOut}>
                Sign out
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
