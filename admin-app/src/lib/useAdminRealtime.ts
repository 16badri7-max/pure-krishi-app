import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

/**
 * Subscribe an Admin workspace page to Supabase Postgres Realtime changes.
 * Debounces multi-table bursts into one reload callback without stale closures.
 */
export function useAdminRealtime(tables: readonly string[], onRefresh: () => void | Promise<void>) {
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const tableKey = tables.join('|');

  useEffect(() => {
    const targetTables = tableKey.split('|').filter(Boolean);
    if (!supabase || targetTables.length === 0) return undefined;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void onRefreshRef.current();
      }, 250);
    };

    let channel = supabase.channel(`pk-admin-rt-${tableKey}`);
    for (const table of targetTables) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule);
    }
    channel.subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase?.removeChannel(channel);
    };
  }, [tableKey]);
}
