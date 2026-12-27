import { useEffect, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

const SAVE_EVERY_MS = 10000;

export function useDraft<T extends Record<string, unknown>>(
  formKey: string,
  userId: string | undefined,
  buildingId: string | undefined,
  values: T,
  enabled = true,
) {
  const lastSnapshot = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || !userId || !buildingId || !isSupabaseConfigured) return;

    const timer = window.setInterval(() => {
      const snapshot = JSON.stringify(values);
      if (snapshot !== lastSnapshot.current) {
        lastSnapshot.current = snapshot;
        supabase
          .from('form_drafts')
          .upsert(
            {
              user_id: userId,
              building_id: buildingId,
              form_key: formKey,
              payload: values,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,building_id,form_key' },
          )
          .then(() => {});
      }
    }, SAVE_EVERY_MS);

    return () => window.clearInterval(timer);
  }, [enabled, formKey, userId, buildingId, values]);
}
