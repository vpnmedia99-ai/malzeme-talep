// Supabase Realtime ile `requests` tablosunu canlı dinler.
// Realtime yalnızca "değişiklik oldu" sinyali taşır; liste her seferinde oturum kontrollü
// /api/requests üzerinden çekilir. Realtime kopsa bile yedek yoklama (polling) listeyi tazeler.
// Depo ekranında listeye yeni "onaylandi" talep düşünce Web Audio API ile ding sesi çalınır.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { apiCall } from '@/lib/api-client';
import { playBeep } from '@/lib/sound';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { errorMessage } from '@/lib/validation';
import type { RequestRow, RequestScope } from '@/lib/types';

export { playBeep, unlockAudio } from '@/lib/sound';

export interface UseRealtimeRequestsOptions {
  scope: RequestScope;
  /** true ise listeye yeni bir "onaylandi" talep eklendiğinde ding sesi çalar (depo ekranı). */
  beepOnNewApproved?: boolean;
  /** Realtime'a ek yedek yenileme aralığı (ms). */
  pollMs?: number;
}

export function useRealtimeRequests({
  scope,
  beepOnNewApproved = false,
  pollMs = 30000,
}: UseRealtimeRequestsOptions) {
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  const knownIds = useRef<Set<string> | null>(null);
  const inFlight = useRef(false);
  const again = useRef(false);
  const mounted = useRef(true);

  const refresh = useCallback(async (): Promise<void> => {
    if (inFlight.current) {
      again.current = true;
      return;
    }
    inFlight.current = true;
    try {
      do {
        again.current = false;
        const data = await apiCall<{ requests?: RequestRow[] }>(`/api/requests?scope=${scope}`);
        const list = Array.isArray(data.requests) ? data.requests : [];

        if (beepOnNewApproved) {
          const previous = knownIds.current;
          if (previous && list.some((r) => r.status === 'onaylandi' && !previous.has(r.id))) {
            playBeep();
          }
          knownIds.current = new Set(list.map((r) => r.id));
        }

        if (mounted.current) {
          setRequests(list);
          setError(null);
        }
      } while (again.current);
    } catch (e) {
      if (mounted.current) setError(errorMessage(e));
    } finally {
      inFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [scope, beepOnNewApproved]);

  useEffect(() => {
    mounted.current = true;
    knownIds.current = null;
    void refresh();

    let debounce: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        void refresh();
      }, 300);
    };

    const supabase = getBrowserSupabase();
    let channel: RealtimeChannel | null = null;
    if (supabase) {
      channel = supabase
        .channel(`requests-${scope}-${Math.random().toString(36).slice(2, 10)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, () => schedule())
        .subscribe((status) => {
          const state = String(status);
          if (!mounted.current) return;
          setLive(state === 'SUBSCRIBED');
          // Yeniden bağlanınca arada kaçan değişiklikleri al
          if (state === 'SUBSCRIBED') schedule();
        });
    }

    const poll = setInterval(() => {
      void refresh();
    }, pollMs);

    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);

    return () => {
      mounted.current = false;
      if (debounce) clearTimeout(debounce);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [refresh, scope, pollMs]);

  return { requests, loading, error, live, refresh };
}
