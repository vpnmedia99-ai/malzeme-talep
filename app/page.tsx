import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { homePathForRole } from '@/lib/labels';

export const dynamic = 'force-dynamic';

// Normalde middleware yönlendirir; bu sayfa yedek olarak kalır.
export default async function HomePage() {
  const session = await getSession();
  redirect(session ? homePathForRole(session.role) : '/login');
}
