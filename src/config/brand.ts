/**
 * Centralized brand configuration (DEC-07).
 * Switching the public display name (e.g. JalKram / SahiJal / JarPass) is a 1-line change here.
 */
export const BRAND = {
  displayName: 'SahiJal',
  displayNameDevanagari: 'सहीजल',
  codename: 'Project Water',
  tagline: 'Tracked 20L Drinking Water Delivery',
  city: 'Bhagalpur, Bihar',
  pilotSupplierId: (import.meta.env.VITE_PILOT_SUPPLIER_ID as string | undefined) || 'SUP-BGP-01',
  apiBaseUrl: '/api/v1',
} as const;

export function formatPaiseINR(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const e164 = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${e164}?text=${encodeURIComponent(message)}`;
}

export function buildTelLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const e164 = digits.length === 10 ? `+91${digits}` : `+${digits}`;
  return `tel:${e164}`;
}

export function buildMapsSearchLink(query: string): string {
  return `https://maps.google.com/?q=${encodeURIComponent(query)}`;
}

export function buildUpiDeepLink(vpa: string, payeeName: string, amountPaise: number, note: string): string {
  const amt = (amountPaise / 100).toFixed(2);
  return `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(payeeName)}&am=${encodeURIComponent(amt)}&cu=INR&tn=${encodeURIComponent(note)}`;
}
