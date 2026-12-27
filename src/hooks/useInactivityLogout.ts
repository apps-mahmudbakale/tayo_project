import { useCallback, useEffect, useRef, useState } from 'react';

const IDLE_LIMIT_MS = 5 * 60 * 1000; // 5 minutes
const WARNING_BEFORE_MS = 60 * 1000; // Warning at 4 minutes (60s before logout)
const EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;

export function useInactivityLogout({
  onLogout,
  paused = false,
  enabled = true,
}: {
  onLogout: () => void;
  paused?: boolean;
  enabled?: boolean;
}) {
  const [warning, setWarning] = useState(false);
  const idleTimer = useRef<number | null>(null);
  const warnTimer = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (idleTimer.current) window.clearTimeout(idleTimer.current);
    if (warnTimer.current) window.clearTimeout(warnTimer.current);
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    setWarning(false);
    if (!enabled || paused) return;

    warnTimer.current = window.setTimeout(() => setWarning(true), IDLE_LIMIT_MS - WARNING_BEFORE_MS);
    idleTimer.current = window.setTimeout(onLogout, IDLE_LIMIT_MS);
  }, [clearTimers, enabled, onLogout, paused]);

  useEffect(() => {
    reset();
    EVENTS.forEach((evt) => window.addEventListener(evt, reset, { passive: true }));
    return () => {
      EVENTS.forEach((evt) => window.removeEventListener(evt, reset));
      clearTimers();
    };
  }, [reset, clearTimers]);

  return { warning, stayAwake: reset };
}
