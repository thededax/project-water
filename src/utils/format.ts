import type { DayOfWeek, DeliverySlotId, JarStatus, OrderStatus, PaymentStatus } from '../types/domain';

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateIST(isoOrDate: string): string {
  if (!isoOrDate) return '—';
  const date = isoOrDate.length === 10 ? new Date(`${isoOrDate}T00:00:00+05:30`) : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeIST(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function todayDateIST(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function addDaysIST(dateStr: string, days: number): string {
  const base = new Date(`${dateStr}T00:00:00+05:30`);
  const date = new Date(base.getTime() + days * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

const JS_DAY_TO_DOW: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function getDayOfWeekIST(dateStr: string): DayOfWeek {
  const date = new Date(`${dateStr}T00:00:00+05:30`);
  return JS_DAY_TO_DOW[date.getDay()];
}

export function slotLabel(slotId: DeliverySlotId): string {
  switch (slotId) {
    case 'SLOT_MORNING':
      return 'Morning (7 AM – 10 AM)';
    case 'SLOT_AFTERNOON':
      return 'Afternoon (12 PM – 3 PM)';
    case 'SLOT_EVENING':
      return 'Evening (5 PM – 8 PM)';
  }
}

export function jarStatusLabel(status: JarStatus): string {
  return status.replace(/_/g, ' ');
}

export function orderStatusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Out for Delivery':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'Preparing':
    case 'Accepted':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'Pending':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
}

export function paymentStatusBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case 'Paid':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Partially Paid':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Pending':
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
}

export function jarStatusBadgeClass(status: JarStatus): string {
  switch (status) {
    case 'AVAILABLE_AT_PLANT':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'RESERVED_FOR_DELIVERY':
    case 'ASSIGNED_TO_DELIVERY_STAFF':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'WITH_CUSTOMER':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'EMPTY_AWAITING_COLLECTION':
    case 'RETURNED_TO_PLANT':
    case 'UNDER_INSPECTION':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'DAMAGED':
    case 'MISSING':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'RETIRED':
      return 'bg-slate-100 text-slate-600 border-slate-300';
  }
}
