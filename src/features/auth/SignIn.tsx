import {  useState  } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Tablet } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { Button, Card } from '@/components/ui/primitives';

export function SignIn() {
  const { signInWithPin } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [badgeCode, setBadgeCode] = useState('');
  const [deviceCode, setDeviceCode] = useState(
    () => localStorage.getItem('carehub_device_code') || 'TABLET-GB-01',
  );
  const [mode, setMode] = useState<'pin' | 'badge'>('pin');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      localStorage.setItem('carehub_device_code', deviceCode.trim());
      await signInWithPin({
        username: username.trim(),
        pin: pin.trim(),
        deviceCode: deviceCode.trim(),
        badgeCode: mode === 'badge' ? badgeCode.trim() : undefined,
      });
      navigate('/home', { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Username, PIN or badge not recognised.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <Card className="w-full max-w-md p-6 md:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-700 text-white">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">CareHub Pro</h1>
            <p className="text-sm text-slate-600">Registered building tablet & staff sign-in</p>
          </div>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Configure <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> in <code className="font-mono">.env</code> to connect to Supabase.
          </div>
        )}

        <div className="mb-4 flex gap-2">
          <Button
            type="button"
            variant={mode === 'pin' ? 'primary' : 'outline'}
            className="flex-1"
            onClick={() => setMode('pin')}
          >
            Username & PIN
          </Button>
          <Button
            type="button"
            variant={mode === 'badge' ? 'primary' : 'outline'}
            className="flex-1"
            onClick={() => setMode('badge')}
          >
            Badge Scan
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="device-code" className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
              <Tablet className="h-4 w-4" /> Registered Device Code
            </label>
            <input
              id="device-code"
              type="text"
              value={deviceCode}
              onChange={(e) => setDeviceCode(e.target.value)}
              required
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
              placeholder="e.g. TABLET-GB-01"
            />
          </div>

          {mode === 'pin' ? (
            <>
              <div>
                <label htmlFor="username" className="mb-1 block text-sm font-semibold text-slate-700">
                  Username
                </label>
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              <div>
                <label htmlFor="pin" className="mb-1 block text-sm font-semibold text-slate-700">
                  PIN
                </label>
                <input
                  id="pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  required
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base tracking-widest"
                />
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="badge-code" className="mb-1 block text-sm font-semibold text-slate-700">
                Scan Staff Badge
              </label>
              <input
                id="badge-code"
                type="password"
                value={badgeCode}
                onChange={(e) => setBadgeCode(e.target.value)}
                required
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base"
                placeholder="Tap or scan badge..."
              />
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-500">
          5 failed attempts lock the account for 15 minutes. Contact your building manager for recovery.
        </p>
      </Card>
    </div>
  );
}
