import type { Env } from '../../../../lib/env';
import { okJson, withApi } from '../../../../lib/http';
import { addDaysIST, getDayOfWeekIST, getWeekStartIST, isValidDateStr, todayDateIST } from '../../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../../lib/rbac';
import { maybeLazyMaterialize } from '../../../../lib/subscriptions';

// #54 GET /api/v1/admin/dashboard/overview (100% live SQL — zero hardcoded charts!)
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const db = context.env.DB;

    await maybeLazyMaterialize(db, actor.supplierId);

    const url = new URL(context.request.url);
    const today = todayDateIST();
    const rawWeekStart = url.searchParams.get('weekStart')?.trim();
    const weekStart = rawWeekStart && isValidDateStr(rawWeekStart) ? rawWeekStart : getWeekStartIST(today);
    const weekEnd = addDaysIST(weekStart, 6);

    const [
      todayOrdersRow,
      weekVolumeRes,
      subDistRes,
      payTotalsRow,
      pendingVerRow,
      jarCountsRes,
      depositIntegrityRes,
      slotCountsRes,
      unreadNotifRow,
    ] = await Promise.all([
      db
        .prepare(
          `SELECT
             COUNT(CASE WHEN status != 'Cancelled' THEN 1 END) AS total_today,
             COALESCE(SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending_today,
             COALESCE(SUM(CASE WHEN status = 'Out for Delivery' THEN 1 ELSE 0 END), 0) AS out_for_delivery_today,
             COALESCE(SUM(CASE WHEN status = 'Delivered' THEN 1 ELSE 0 END), 0) AS delivered_today,
             COALESCE(SUM(CASE WHEN status = 'Delivered' THEN quantity ELSE 0 END), 0) AS cans_delivered_today
           FROM orders
          WHERE supplier_id = ? AND delivery_date = ?`
        )
        .bind(actor.supplierId, today)
        .first<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT delivery_date, COUNT(*) AS orders_count, COALESCE(SUM(quantity), 0) AS cans_count
             FROM orders
            WHERE supplier_id = ? AND delivery_date BETWEEN ? AND ? AND status != 'Cancelled'
            GROUP BY delivery_date
            ORDER BY delivery_date ASC`
        )
        .bind(actor.supplierId, weekStart, weekEnd)
        .all<{ delivery_date: string; orders_count: number; cans_count: number }>(),
      db
        .prepare(`SELECT status, COUNT(*) AS cnt FROM subscriptions WHERE supplier_id = ? GROUP BY status`)
        .bind(actor.supplierId)
        .all<{ status: string; cnt: number }>(),
      db
        .prepare(
          `SELECT
             COALESCE(SUM(p.amount_due_paise), 0) AS due_paise,
             COALESCE(SUM(p.amount_paid_paise), 0) AS paid_paise,
             COALESCE(SUM(p.outstanding_paise), 0) AS outstanding_paise,
             COALESCE(SUM(p.credit_paise), 0) AS credit_paise
           FROM payments p
           LEFT JOIN orders o ON o.id = p.order_id
          WHERE p.supplier_id = ? AND (o.id IS NULL OR o.status != 'Cancelled')`
        )
        .bind(actor.supplierId)
        .first<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT COUNT(*) AS cnt
             FROM payment_entries pe
             JOIN payments p ON p.id = pe.payment_id
             LEFT JOIN orders o ON o.id = p.order_id
            WHERE pe.supplier_id = ?
              AND pe.verification_status = 'Pending Verification'
              AND (o.id IS NULL OR o.status != 'Cancelled')`
        )
        .bind(actor.supplierId)
        .first<{ cnt: number }>(),
      db
        .prepare(`SELECT status, COUNT(*) AS cnt FROM jars WHERE supplier_id = ? GROUP BY status`)
        .bind(actor.supplierId)
        .all<{ status: string; cnt: number }>(),
      db
        .prepare(
          `SELECT COUNT(*) AS mismatch_count
             FROM (
               SELECT c.id
                 FROM customers c
                 LEFT JOIN deposit_ledger dl ON dl.customer_id = c.id
                WHERE c.supplier_id = ?
                GROUP BY c.id
               HAVING c.deposit_balance_paise != COALESCE(SUM(dl.signed_delta_paise), 0)
             )`
        )
        .bind(actor.supplierId)
        .first<{ mismatch_count: number }>(),
      db
        .prepare(
          `SELECT o.slot_id, sl.label, COUNT(*) AS orders_count
             FROM orders o
             JOIN delivery_slots sl ON sl.id = o.slot_id
            WHERE o.supplier_id = ? AND o.delivery_date = ? AND o.status != 'Cancelled'
            GROUP BY o.slot_id, sl.label`
        )
        .bind(actor.supplierId, today)
        .all(),
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM notifications WHERE supplier_id = ? AND user_id IS NULL AND is_read = 0`)
        .bind(actor.supplierId)
        .first<{ cnt: number }>(),
    ]);

    const volByDate = new Map<string, { orders: number; cans: number }>();
    for (const r of weekVolumeRes.results) {
      volByDate.set(r.delivery_date, { orders: Number(r.orders_count), cans: Number(r.cans_count) });
    }
    const weeklyOrderVolume = Array.from({ length: 7 }, (_, i) => {
      const date = addDaysIST(weekStart, i);
      const bucket = volByDate.get(date) ?? { orders: 0, cans: 0 };
      return {
        date,
        day: getDayOfWeekIST(date),
        orders: bucket.orders,
        cans: bucket.cans,
      };
    });

    const jarStatusCounts: Record<string, number> = {};
    for (const r of jarCountsRes.results) jarStatusCounts[r.status] = Number(r.cnt);

    return okJson(
      {
        todayDateIST: today,
        weekStart,
        kpis: {
          totalOrdersToday: Number(todayOrdersRow?.total_today ?? 0),
          pendingToday: Number(todayOrdersRow?.pending_today ?? 0),
          outForDeliveryToday: Number(todayOrdersRow?.out_for_delivery_today ?? 0),
          deliveredToday: Number(todayOrdersRow?.delivered_today ?? 0),
          cansDeliveredToday: Number(todayOrdersRow?.cans_delivered_today ?? 0),
          pendingVerifications: Number(pendingVerRow?.cnt ?? 0),
          unreadNotifications: Number(unreadNotifRow?.cnt ?? 0),
          depositMismatchCount: Number(depositIntegrityRes?.mismatch_count ?? 0),
        },
        weeklyOrderVolume,
        todaySlotCounts: slotCountsRes.results,
        subscriptionDist: subDistRes.results.map((r) => ({ status: r.status, count: Number(r.cnt) })),
        paymentCollection: {
          duePaise: Number(payTotalsRow?.due_paise ?? 0),
          paidPaise: Number(payTotalsRow?.paid_paise ?? 0),
          outstandingPaise: Number(payTotalsRow?.outstanding_paise ?? 0),
          creditPaise: Number(payTotalsRow?.credit_paise ?? 0),
        },
        jarStatusCounts,
      },
      requestId
    );
  });
