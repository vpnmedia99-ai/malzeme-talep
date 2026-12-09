import type { Metadata } from 'next';
import { requirePageUser } from '@/lib/auth';
import AdminClient from './AdminClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Yönetim – Malzeme Talep',
};

export default async function AdminPage() {
  const user = await requirePageUser(['admin']);
  return <AdminClient user={user} />;
}
