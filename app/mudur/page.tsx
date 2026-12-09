import type { Metadata } from 'next';
import { requirePageUser } from '@/lib/auth';
import MudurClient from './MudurClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Onay Bekleyenler – Müdür',
};

export default async function MudurPage() {
  const user = await requirePageUser(['mudur', 'admin']);
  return <MudurClient user={user} />;
}
