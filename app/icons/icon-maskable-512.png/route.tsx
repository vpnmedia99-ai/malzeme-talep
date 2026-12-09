import { renderAppIcon } from '@/lib/app-icon';

export const dynamic = 'force-static';

// Çizim güvenli alanın (merkezdeki %80) içinde kaldığı için "maskable" olarak da kullanılabilir.
export function GET() {
  return renderAppIcon(512);
}
