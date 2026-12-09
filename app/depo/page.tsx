import type { Metadata } from 'next';
import { requirePageUser } from '@/lib/auth';
import DepoClient from './DepoClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Depo – Onaylı Talepler',
};

export default async function DepoPage() {
  const user = await requirePageUser(['depocu', 'admin']);
  return <DepoClient user={user} />;
}
