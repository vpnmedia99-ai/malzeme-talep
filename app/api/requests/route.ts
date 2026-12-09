import { NextResponse, type NextRequest } from 'next/server';
import { requireApiUser, userDepartment } from '@/lib/auth';
import { jsonError, readJsonBody } from '@/lib/http';
import { GENERAL_DEPARTMENT, formatQty, urgencyPrefix } from '@/lib/labels';
import { notifySafely, sendPushToRole } from '@/lib/push';
import { REQUEST_SELECT, mapRequest, mapRequests } from '@/lib/requests';
import { getAdminClient } from '@/lib/supabase/server';
import { isRequestScope, isUrgency, type RequestScope, type Role } from '@/lib/types';
import { cleanLine, cleanMultiline, errorMessage, isUuid, parseQty } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type QueryResult = { data: unknown; error: { message: string } | null };

const SCOPE_ROLES: Record<RequestScope, readonly Role[]> = {
  mine: ['formen', 'admin'],
  pending: ['mudur', 'admin'],
  approved: ['depocu', 'admin'],
  history: ['mudur', 'depocu', 'admin'],
};

const DEFAULT_SCOPE: Record<Role, RequestScope> = {
  formen: 'mine',
  mudur: 'pending',
  depocu: 'approved',
  admin: 'pending',
};

/**
 * Talep listesi.
 *  scope=mine     -> formenin kendi talepleri
 *  scope=pending  -> müdürün bölümündeki onay bekleyenler ('Genel' müdür ve yönetici: tümü)
 *  scope=approved -> depoya düşen onaylı talepler
 *  scope=history  -> son işlenenler
 */
export async function GET(req: NextRequest) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const user = auth.user;

  const scopeParam = req.nextUrl.searchParams.get('scope');
  const scope: RequestScope = isRequestScope(scopeParam) ? scopeParam : DEFAULT_SCOPE[user.role];
  if (!SCOPE_ROLES[scope].includes(user.role)) {
    return jsonError('Bu listeyi görme yetkiniz yok.', 403);
  }

  const supabase = getAdminClient();
  const base = () => supabase.from('requests').select(REQUEST_SELECT);
  const ownDepartment = userDepartment(user);
  const restrictDepartment = user.role === 'mudur' && ownDepartment !== GENERAL_DEPARTMENT;

  try {
    let result: QueryResult;
    if (scope === 'mine') {
      result = await base().eq('created_by', user.id).order('created_at', { ascending: false }).limit(50);
    } else if (scope === 'pending') {
      let query = base().eq('status', 'bekliyor');
      if (restrictDepartment) query = query.eq('department', ownDepartment);
      result = await query
        .order('urgency', { ascending: false })
        .order('created_at', { ascending: true })
        .limit(200);
    } else if (scope === 'approved') {
      result = await base()
        .eq('status', 'onaylandi')
        .order('urgency', { ascending: false })
        .order('approved_at', { ascending: true })
        .limit(200);
    } else if (user.role === 'depocu') {
      result = await base()
        .in('status', ['teslim_edildi', 'stokta_yok'])
        .order('delivered_at', { ascending: false, nullsFirst: false })
        .limit(50);
    } else {
      let query = base().neq('status', 'bekliyor');
      if (restrictDepartment) query = query.eq('department', ownDepartment);
      result = await query.order('approved_at', { ascending: false, nullsFirst: false }).limit(50);
    }
    if (result.error) throw new Error(result.error.message);
    return NextResponse.json({ requests: mapRequests(result.data) });
  } catch (e) {
    return jsonError(`Talepler alınamadı: ${errorMessage(e)}`, 500);
  }
}

/** Yeni talep (sadece formen / yönetici). client_request_id ile çift kayıt engellenir. */
export async function POST(req: NextRequest) {
  const auth = await requireApiUser(['formen', 'admin']);
  if (!auth.ok) return auth.response;
  const user = auth.user;

  const body = await readJsonBody(req);
  if (!body) return jsonError('Geçersiz istek gövdesi.');

  const clientRequestId = body.client_request_id;
  if (!isUuid(clientRequestId)) return jsonError('client_request_id geçersiz.');
  const materialName = cleanLine(body.material_name, 200);
  if (!materialName) return jsonError('Malzeme adı gerekli.');
  const unit = cleanLine(body.unit, 30) || 'Adet';
  const quantity = parseQty(body.requested_qty);
  if (quantity === null) return jsonError('Geçerli bir miktar girin.');
  const rawUrgency = body.urgency;
  const urgency = isUrgency(rawUrgency) ? rawUrgency : 'normal';
  const note = cleanMultiline(body.note, 500) || null;
  const rawMaterialId = body.material_id;
  const materialId = isUuid(rawMaterialId) ? rawMaterialId : null;
  const department = userDepartment(user);

  const supabase = getAdminClient();
  try {
    // Aynı talep daha önce kaydedildiyse (ağ kopması sonrası tekrar gönderim) onu döndür
    const existing = await supabase
      .from('requests')
      .select(REQUEST_SELECT)
      .eq('client_request_id', clientRequestId)
      .maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data) {
      const row = mapRequest(existing.data);
      if (row.created_by !== user.id) return jsonError('Bu talep kimliği başka bir kayıtta kullanılmış.', 409);
      return NextResponse.json({ request: row, duplicate: true });
    }

    // Katalogdan seçilen malzeme gerçekten var mı?
    let validMaterialId: string | null = null;
    if (materialId) {
      const material = await supabase.from('materials').select('id').eq('id', materialId).maybeSingle();
      if (!material.error && material.data) validMaterialId = materialId;
    }

    const inserted = await supabase
      .from('requests')
      .insert({
        client_request_id: clientRequestId,
        department,
        material_id: validMaterialId,
        material_name: materialName,
        unit,
        requested_qty: quantity,
        urgency,
        status: 'bekliyor',
        note,
        created_by: user.id,
      })
      .select(REQUEST_SELECT)
      .single();

    if (inserted.error) {
      if (inserted.error.code === '23505') {
        const again = await supabase
          .from('requests')
          .select(REQUEST_SELECT)
          .eq('client_request_id', clientRequestId)
          .maybeSingle();
        if (again.data) return NextResponse.json({ request: mapRequest(again.data), duplicate: true });
      }
      throw new Error(inserted.error.message);
    }

    const request = mapRequest(inserted.data);

    await notifySafely(() =>
      sendPushToRole('mudur', department, {
        title: `${urgencyPrefix(urgency)}Yeni malzeme talebi`,
        body: `${department} · ${user.full_name}: ${materialName} — ${formatQty(quantity)} ${unit}`,
        url: '/mudur',
        urgent: urgency !== 'normal',
        tag: `talep-${request.id}`,
      }),
    );

    return NextResponse.json({ request, duplicate: false }, { status: 201 });
  } catch (e) {
    return jsonError(`Talep kaydedilemedi: ${errorMessage(e)}`, 500);
  }
}
