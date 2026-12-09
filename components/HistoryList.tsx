'use client';

import RequestItem from '@/components/RequestItem';
import { EmptyState, ErrorBox, Loading } from '@/components/ui';
import { useRealtimeRequests } from '@/hooks/useRealtimeRequests';

/** Son işlenen talepler (müdür: bölümün kararları, depocu: teslim / stokta yok). */
export default function HistoryList() {
  const { requests, loading, error } = useRealtimeRequests({ scope: 'history', pollMs: 60000 });

  return (
    <section className="space-y-3">
      {error ? <ErrorBox text={error} /> : null}
      {loading ? (
        <Loading />
      ) : requests.length === 0 ? (
        <EmptyState text="Henüz işlenmiş talep yok." />
      ) : (
        requests.map((r) => <RequestItem key={r.id} r={r} showCreator />)
      )}
    </section>
  );
}
