import { NextResponse, type NextRequest } from 'next/server';
import { requireApiUser } from '@/lib/auth';
import { jsonError, readJsonBody } from '@/lib/http';
import { getAdminClient } from '@/lib/supabase/server';
import { cleanLine, errorMessage } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_IMPORT_ROWS = 2000;

/**
 * Malzeme arama / listeleme (oturum açmış herkes).
 *  ?q=vida      -> otomatik tamamlama (varsayılan 15 sonuç)
 *  (q olmadan)  -> ada göre ilk N kayıt + toplam sayı
 */
export async function GET(req: NextRequest) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const params = req.nextUrl.searchParams;
  const q = cleanLine(params.get('q'), 60);
  const limitParam = Number(params.get('limit'));
  const limit =
    Number.isFinite(limitParam) && limitParam > 0 ? Math.min(Math.floor(limitParam), 100) : q ? 15 : 50;

  try {
    const supabase = getAdminClient();
    if (q) {
      // PostgREST filtre sözdizimini bozabilecek karakterleri temizle
      const words = q
        .replace(/[%_\\,()*:"']/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 5);
      if (words.length === 0) return NextResponse.json({ materials: [] });

      let query = supabase.from('materials').select('id, code, name, default_unit');
      if (words.length === 1) {
        query = query.or(`name.ilike.%${words[0]}%,code.ilike.%${words[0]}%`);
      } else {
        for (const word of words) query = query.ilike('name', `%${word}%`);
      }
      const { data, error } = await query.order('name', { ascending: true }).limit(limit);
      if (error) throw new Error(error.message);
      return NextResponse.json({ materials: data ?? [] });
    }

    const { data, error, count } = await supabase
      .from('materials')
      .select('id, code, name, default_unit', { count: 'exact' })
      .order('name', { ascending: true })
      .limit(limit);
    if (error) throw new Error(error.message);
    return NextResponse.json({ materials: data ?? [], total: count ?? 0 });
  } catch (e) {
    return jsonError(`Malzemeler alınamadı: ${errorMessage(e)}`, 500);
  }
}

/** Toplu katalog ekleme (sadece yönetici). Gövde: { items: [{ code?, name, default_unit? }] } */
export async function POST(req: NextRequest) {
  const auth = await requireApiUser(['admin']);
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(req);
  const items = Array.isArray(body?.items) ? (body?.items as unknown[]) : null;
  if (!items || items.length === 0) return jsonError('Eklenecek malzeme bulunamadı.');
  if (items.length > MAX_IMPORT_ROWS) {
    return jsonError(`Tek seferde en fazla ${MAX_IMPORT_ROWS} satır gönderilebilir.`);
  }

  const cleaned = items
    .map((item) => {
      const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        code: cleanLine(row.code, 50) || null,
        name: cleanLine(row.name, 200),
        default_unit: cleanLine(row.default_unit, 30) || 'Adet',
      };
    })
    .filter((row) => row.name.length > 0);
  const invalidCount = items.length - cleaned.length;

  if (cleaned.length === 0) return jsonError('Geçerli malzeme adı içeren satır yok.');

  try {
    const { data, error } = await getAdminClient().rpc('import_materials', { items: cleaned });
    if (error) throw new Error(error.message);
    const result = (data && typeof data === 'object' ? data : {}) as {
      inserted?: number;
      updated?: number;
      skipped?: number;
    };
    return NextResponse.json({
      inserted: result.inserted ?? 0,
      updated: result.updated ?? 0,
      skipped: (result.skipped ?? 0) + invalidCount,
    });
  } catch (e) {
    return jsonError(`Katalog güncellenemedi: ${errorMessage(e)}`, 500);
  }
}
