export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

const JS_DAY_TO_DOW: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function isValidDateStr(dateStr: string): boolean {
  if (!DATE_RE.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return false;
  return formatIsoToDateIST(parsed) === dateStr;
}

export function formatIsoToDateIST(date: Date): string {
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

export function todayDateIST(now: Date = new Date()): string {
  return formatIsoToDateIST(now);
}

export function addDaysIST(dateStr: string, days: number): string {
  const base = new Date(`${dateStr}T00:00:00+05:30`);
  const next = new Date(base.getTime() + days * 86_400_000);
  return formatIsoToDateIST(next);
}

export function getDayOfWeekIST(dateStr: string): DayOfWeek {
  const date = new Date(`${dateStr}T00:00:00+05:30`);
  return JS_DAY_TO_DOW[date.getUTCDay() === undefined ? date.getDay() : new Date(date.getTime() + 5.5 * 3_600_000).getUTCDay()];
}

export function getWeekStartIST(dateStr: string): string {
  const dow = getDayOfWeekIST(dateStr);
  const offsets: Record<DayOfWeek, number> = {
    Mon: 0,
    Tue: -1,
    Wed: -2,
    Thu: -3,
    Fri: -4,
    Sat: -5,
    Sun: -6,
  };
  return addDaysIST(dateStr, offsets[dow]);
}

export function encodeCursor(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeCursor(cursor: string | null): string | null {
  if (!cursor || cursor.length > 256) return null;
  try {
    const padded = cursor.replace(/-/g, '+').replace(/_/g, '/');
    const mod = padded.length % 4;
    const base64 = mod === 0 ? padded : padded + '='.repeat(4 - mod);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function sanitizeCsvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

export function normalizeUtr(utr: string | undefined | null): string | null {
  if (!utr) return null;
  const trimmed = utr.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

export function formatPaiseToInrPlain(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  return `${sign}${(abs / 100).toFixed(2)}`;
}
