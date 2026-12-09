import type { Metadata } from 'next';
import { requirePageUser } from '@/lib/auth';
import FormenClient from './FormenClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Malzeme Talebi – Formen',
};

export default async function FormenPage() {
  const user = await requirePageUser(['formen', 'admin']);
  return <FormenClient user={user} />;
}
