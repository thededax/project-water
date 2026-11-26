import type { PaymentEntry, PaymentMethod, PaymentRecord, PaymentStatus } from '../types/domain';

export function computePaymentStatus(amountDue: number, amountPaid: number): PaymentStatus {
  if (amountPaid <= 0) return 'Pending';
  if (amountPaid >= amountDue) return 'Paid';
  return 'Partially Paid';
}

/**
 * Appends a new PaymentEntry to an existing PaymentRecord without overwriting
 * prior transaction history.
 */
export function appendPaymentEntry(
  record: PaymentRecord,
  amount: number,
  method: PaymentMethod,
  recordedBy: string,
  note?: string
): PaymentRecord {
  if (amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  const nowIso = new Date().toISOString();
  const entry: PaymentEntry = {
    id: `PAYE-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    paymentRecordId: record.id,
    amount,
    method,
    recordedBy,
    note,
    recordedAt: nowIso,
  };

  const newAmountPaid = Math.min(record.amountDue, record.amountPaid + amount);
  const newOutstanding = Math.max(0, record.amountDue - newAmountPaid);
  const newStatus = computePaymentStatus(record.amountDue, newAmountPaid);

  return {
    ...record,
    amountPaid: newAmountPaid,
    outstandingAmount: newOutstanding,
    method,
    status: newStatus,
    paymentDate: nowIso,
    entries: [...record.entries, entry],
    updatedAt: nowIso,
  };
}
