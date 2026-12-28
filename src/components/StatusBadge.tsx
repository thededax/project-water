import React from 'react';
import { AlertCircle, CheckCircle2, Clock, PackageCheck, Truck, XCircle } from 'lucide-react';

interface StatusBadgeProps {
  status: string;
  className?: string;
}

const STYLE_MAP: Record<string, { bg: string; icon: React.FC<{ className?: string }> }> = {
  Delivered: { bg: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: CheckCircle2 },
  Paid: { bg: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: CheckCircle2 },
  Verified: { bg: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: CheckCircle2 },
  Active: { bg: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: CheckCircle2 },
  AVAILABLE_AT_PLANT: { bg: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: PackageCheck },
  Overpaid: { bg: 'bg-petrol-light text-petrol border-petrol/20', icon: CheckCircle2 },
  'Out for Delivery': { bg: 'bg-petrol-light text-petrol border-petrol/25', icon: Truck },
  ASSIGNED_TO_DELIVERY_STAFF: { bg: 'bg-petrol-light text-petrol border-petrol/25', icon: Truck },
  WITH_CUSTOMER: { bg: 'bg-sky-50 text-sky-900 border-sky-200', icon: PackageCheck },
  Accepted: { bg: 'bg-sky-50 text-sky-900 border-sky-200', icon: Clock },
  Preparing: { bg: 'bg-sky-50 text-sky-900 border-sky-200', icon: Clock },
  RESERVED_FOR_DELIVERY: { bg: 'bg-sky-50 text-sky-900 border-sky-200', icon: Clock },
  Pending: { bg: 'bg-amber-soft text-amber-text border-amber-300', icon: Clock },
  'Pending Verification': { bg: 'bg-amber-soft text-amber-text border-amber-300', icon: Clock },
  'Partially Paid': { bg: 'bg-amber-soft text-amber-text border-amber-300', icon: Clock },
  Paused: { bg: 'bg-amber-soft text-amber-text border-amber-300', icon: Clock },
  EMPTY_AWAITING_COLLECTION: { bg: 'bg-amber-soft text-amber-text border-amber-300', icon: AlertCircle },
  RETURNED_TO_PLANT: { bg: 'bg-amber-soft text-amber-text border-amber-300', icon: Clock },
  UNDER_INSPECTION: { bg: 'bg-amber-soft text-amber-text border-amber-300', icon: AlertCircle },
  Cancelled: { bg: 'bg-rose-50 text-rose-800 border-rose-200', icon: XCircle },
  Failed: { bg: 'bg-rose-50 text-rose-800 border-rose-200', icon: XCircle },
  Rejected: { bg: 'bg-rose-50 text-rose-800 border-rose-200', icon: XCircle },
  DAMAGED: { bg: 'bg-rose-50 text-rose-800 border-rose-200', icon: AlertCircle },
  MISSING: { bg: 'bg-rose-50 text-rose-800 border-rose-200', icon: AlertCircle },
  RETIRED: { bg: 'bg-slate-100 text-slate-700 border-slate-300', icon: XCircle },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className = '' }) => {
  const entry = STYLE_MAP[status] ?? { bg: 'bg-slate-100 text-slate-700 border-slate-300', icon: AlertCircle };
  const Icon = entry.icon;
  const label = status.includes('_') ? status.replace(/_/g, ' ') : status;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold leading-5 ${entry.bg} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
