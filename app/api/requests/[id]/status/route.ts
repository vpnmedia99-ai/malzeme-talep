import { NextResponse, type NextRequest } from 'next/server';
import { canManageDepartment, requireApiUser } from '@/lib/auth';
import { jsonError, readJsonBody } from '@/lib/http';
import { STATUS_LABELS, formatQty, urgencyPrefix } from '@/lib/labels';
import { notifySafely, sendPushToRole, sendPushToUsers } from '@/lib/push';
import { getRequestById, updateRequestIfStatus } from '@/lib/requests';
import { isStatusAction } from '@/lib/types';
import { cleanMultiline, errorMessage, isUuid, parseQty } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

/**
 * Talep durumunu değiştirir.
 *  Müdür:  { action: 'onayla', qty? } | { action: 'reddet', note }      -> sadece 'bekliyor' talepler
 *  Depocu: { action: 'teslim_et', qty?, note? } | { action: 'stokta_yok', note } -> sadece 'onaylandi' talepler
 */
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError('Geçersiz talep kimliği.');

  const auth = await requireApiUser(['mudur', 'depocu', 'admin']);
  if (!auth.ok) return auth.response;
  const user = auth.user;

  const body = (await readJsonBody(req)) ?? {};
  const action = body.action;
  if (!isStatusAction(action)) return jsonError('Geçersiz işlem.');
  const note = cleanMultiline(body.note, 500);

  try {
    const current = await getRequestById(id);
    if (!current) return jsonError('Talep bulunamadı.', 404);
    const now = new Date().toISOString();
    const notBusyMessage = `Bu talep artık bu işlem için uygun değil (durum: ${STATUS_LABELS[current.status]}).`;

    // ------------------------- Müdür işlemleri -------------------------
    if (action === 'onayla' || action === 'reddet') {
      if (user.role !== 'mudur' && user.role !== 'admin') {
        return jsonError('Onay/ret işlemi sadece müdür tarafından yapılabilir.', 403);
      }
      if (!canManageDepartment(user, current.department)) {
        return jsonError('Bu bölümün taleplerini onaylama yetkiniz yok.', 403);
      }
      if (current.status !== 'bekliyor') return jsonError(notBusyMessage, 409);

      if (action === 'onayla') {
        const quantity = isEmpty(body.qty) ? current.requested_qty : parseQty(body.qty);
        if (quantity === null || quantity <= 0) return jsonError('Geçerli bir onay miktarı girin.');

        const updated = await updateRequestIfStatus(id, 'bekliyor', {
          status: 'onaylandi',
          approved_qty: quantity,
          approved_by: user.id,
          approved_at: now,
        });
        if (!updated) return jsonError('Talep bu arada başka biri tarafından işlendi.', 409);

        const qtyText = `${formatQty(quantity)} ${updated.unit}`;
        const changed = quantity !== updated.requested_qty;
        await notifySafely(() =>
          Promise.all([
            sendPushToRole('depocu', null, {
              title: `${urgencyPrefix(updated.urgency)}Depoya onaylı talep`,
              body: `${updated.material_name} — ${qtyText} · ${updated.department} (${updated.creator_name ?? 'Formen'})`,
              url: '/depo',
              urgent: updated.urgency !== 'normal',
              tag: `talep-${updated.id}`,
            }),
            sendPushToUsers([updated.created_by], {
              title: '✅ Talebiniz onaylandı',
              body: `${updated.material_name}: ${qtyText}${changed ? ` (talep: ${formatQty(updated.requested_qty)})` : ''} — depoya iletildi.`,
              url: '/formen',
              tag: `talep-${updated.id}`,
            }),
          ]),
        );
        return NextResponse.json({ request: updated });
      }

      // reddet
      if (note.length < 2) return jsonError('Ret sebebi yazmak zorunludur.');
      const updated = await updateRequestIfStatus(id, 'bekliyor', {
        status: 'reddedildi',
        approved_by: user.id,
        approved_at: now,
        reject_or_warehouse_note: note,
      });
      if (!updated) return jsonError('Talep bu arada başka biri tarafından işlendi.', 409);

      await notifySafely(() =>
        sendPushToUsers([updated.created_by], {
          title: '❌ Talebiniz reddedildi',
          body: `${updated.material_name}: ${note}`,
          url: '/formen',
          urgent: updated.urgency !== 'normal',
          tag: `talep-${updated.id}`,
        }),
      );
      return NextResponse.json({ request: updated });
    }

    // ------------------------- Depocu işlemleri -------------------------
    if (user.role !== 'depocu' && user.role !== 'admin') {
      return jsonError('Teslim/stok işlemi sadece depocu tarafından yapılabilir.', 403);
    }
    if (current.status !== 'onaylandi') return jsonError(notBusyMessage, 409);

    if (action === 'teslim_et') {
      const fallback = current.approved_qty ?? current.requested_qty;
      const quantity = isEmpty(body.qty) ? fallback : parseQty(body.qty);
      if (quantity === null || quantity <= 0) return jsonError('Geçerli bir teslim miktarı girin.');

      const patch: Record<string, unknown> = {
        status: 'teslim_edildi',
        delivered_qty: quantity,
        delivered_by: user.id,
        delivered_at: now,
      };
      if (note) patch.reject_or_warehouse_note = note;

      const updated = await updateRequestIfStatus(id, 'onaylandi', patch);
      if (!updated) return jsonError('Talep bu arada başka biri tarafından işlendi.', 409);

      await notifySafely(() =>
        sendPushToUsers([updated.created_by], {
          title: '📦 Malzemeniz teslim edildi',
          body: `${updated.material_name}: ${formatQty(quantity)} ${updated.unit}${note ? ` — ${note}` : ''}`,
          url: '/formen',
          tag: `talep-${updated.id}`,
        }),
      );
      return NextResponse.json({ request: updated });
    }

    // stokta_yok
    if (note.length < 2) return jsonError('Stokta yok açıklaması yazmak zorunludur.');
    const updated = await updateRequestIfStatus(id, 'onaylandi', {
      status: 'stokta_yok',
      delivered_by: user.id,
      delivered_at: now,
      reject_or_warehouse_note: note,
    });
    if (!updated) return jsonError('Talep bu arada başka biri tarafından işlendi.', 409);

    const qtyText = `${formatQty(updated.approved_qty ?? updated.requested_qty)} ${updated.unit}`;
    await notifySafely(() =>
      sendPushToUsers([updated.created_by, updated.approved_by], {
        title: `${urgencyPrefix(updated.urgency)}⚠️ Stokta yok`,
        body: `${updated.material_name} (${qtyText}) · ${updated.department}: ${note}`,
        url: '/formen',
        urgent: true,
        tag: `talep-${updated.id}`,
      }),
    );
    return NextResponse.json({ request: updated });
  } catch (e) {
    return jsonError(`İşlem yapılamadı: ${errorMessage(e)}`, 500);
  }
}
