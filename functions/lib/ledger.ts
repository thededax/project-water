import { nowIso } from './ids';

export type PaymentStatus = 'Pending' | 'Partially Paid' | 'Paid' | 'Overpaid' | 'Refunded';

export interface RecomputedBalance {
  amountDuePaise: number;
  amountPaidPaise: number;
  outstandingPaise: number;
  creditPaise: number;
  status: PaymentStatus;
}

/**
 * Computes exact payment balance from verified entries.
 * NEVER silently caps overpayment — excess goes into `creditPaise` with `status='Overpaid'`.
 */
export function computeBalanceFromTotals(
  amountDuePaise: number,
  verifiedPaymentsPaise: number,
  verifiedCreditsPaise: number,
  verifiedRefundsPaise: number
): RecomputedBalance {
  const grossPaid = verifiedPaymentsPaise + verifiedCreditsPaise;
  const netPaid = grossPaid - verifiedRefundsPaise;

  if (verifiedRefundsPaise > 0 && netPaid <= 0) {
    return {
      amountDuePaise,
      amountPaidPaise: Math.max(0, netPaid),
      outstandingPaise: amountDuePaise,
      creditPaise: 0,
      status: 'Refunded',
    };
  }

  if (netPaid <= 0) {
    return {
      amountDuePaise,
      amountPaidPaise: 0,
      outstandingPaise: amountDuePaise,
      creditPaise: 0,
      status: 'Pending',
    };
  }

  if (netPaid < amountDuePaise) {
    return {
      amountDuePaise,
      amountPaidPaise: netPaid,
      outstandingPaise: amountDuePaise - netPaid,
      creditPaise: 0,
      status: 'Partially Paid',
    };
  }

  if (netPaid === amountDuePaise) {
    return {
      amountDuePaise,
      amountPaidPaise: netPaid,
      outstandingPaise: 0,
      creditPaise: 0,
      status: 'Paid',
    };
  }

  return {
    amountDuePaise,
    amountPaidPaise: netPaid,
    outstandingPaise: 0,
    creditPaise: netPaid - amountDuePaise,
    status: 'Overpaid',
  };
}

/**
 * Recomputes a `payments` row atomically from verified `payment_entries` and syncs `orders.payment_status`.
 */
export async function recomputePaymentAndSyncOrder(
  db: D1Database,
  supplierId: string,
  paymentId: string
): Promise<{
  id: string;
  payment_code: string;
  order_id: string | null;
  customer_id: string;
  amount_due_paise: number;
  amount_paid_paise: number;
  outstanding_paise: number;
  credit_paise: number;
  status: PaymentStatus;
  last_payment_at: string | null;
  updated_at: string;
}> {
  const pay = await db
    .prepare(
      `SELECT id, payment_code, order_id, customer_id, amount_due_paise
         FROM payments
        WHERE id = ? AND supplier_id = ?`
    )
    .bind(paymentId, supplierId)
    .first<{
      id: string;
      payment_code: string;
      order_id: string | null;
      customer_id: string;
      amount_due_paise: number;
    }>();

  if (!pay) {
    throw new Error(`Payment not found: ${paymentId}`);
  }

  const agg = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN verification_status = 'Verified' AND entry_type = 'PAYMENT' THEN amount_paise ELSE 0 END), 0) AS pay_sum,
         COALESCE(SUM(CASE WHEN verification_status = 'Verified' AND entry_type = 'CREDIT_ADJUSTMENT' THEN amount_paise ELSE 0 END), 0) AS credit_sum,
         COALESCE(SUM(CASE WHEN verification_status = 'Verified' AND entry_type = 'REFUND' THEN amount_paise ELSE 0 END), 0) AS refund_sum,
         MAX(CASE WHEN verification_status = 'Verified' AND entry_type IN ('PAYMENT','CREDIT_ADJUSTMENT') THEN COALESCE(verified_at, created_at) ELSE NULL END) AS last_paid
       FROM payment_entries
      WHERE payment_id = ? AND supplier_id = ?`
    )
    .bind(paymentId, supplierId)
    .first<{ pay_sum: number; credit_sum: number; refund_sum: number; last_paid: string | null }>();

  const bal = computeBalanceFromTotals(
    pay.amount_due_paise,
    Number(agg?.pay_sum ?? 0),
    Number(agg?.credit_sum ?? 0),
    Number(agg?.refund_sum ?? 0)
  );
  const now = nowIso();

  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE payments
            SET amount_paid_paise = ?,
                outstanding_paise = ?,
                credit_paise = ?,
                status = ?,
                last_payment_at = ?,
                updated_at = ?
          WHERE id = ? AND supplier_id = ?`
      )
      .bind(
        bal.amountPaidPaise,
        bal.outstandingPaise,
        bal.creditPaise,
        bal.status,
        agg?.last_paid ?? null,
        now,
        paymentId,
        supplierId
      ),
  ];

  if (pay.order_id) {
    stmts.push(
      db
        .prepare(
          `UPDATE orders
              SET payment_status = ?, updated_at = ?
            WHERE id = ? AND supplier_id = ?`
        )
        .bind(bal.status, now, pay.order_id, supplierId)
    );
  }

  await db.batch(stmts);

  return {
    id: pay.id,
    payment_code: pay.payment_code,
    order_id: pay.order_id,
    customer_id: pay.customer_id,
    amount_due_paise: bal.amountDuePaise,
    amount_paid_paise: bal.amountPaidPaise,
    outstanding_paise: bal.outstandingPaise,
    credit_paise: bal.creditPaise,
    status: bal.status,
    last_payment_at: agg?.last_paid ?? null,
    updated_at: now,
  };
}
