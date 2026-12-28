function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (const b of bytes) {
    hex += b.toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Generates an opaque 128-bit CSPRNG QR token: `OW1_<22-char-base64url>`.
 * Contains ZERO jarId, supplierId, sequence number, or PII.
 */
export function generateOpaqueQrToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return `OW1_${toBase64Url(bytes)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

export async function hmacSha256Hex(input: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input));
  return toHex(sig);
}

export function maskCodePreview(raw: string): string {
  const trimmed = raw.trim();
  if (/^JAR-\d{4,}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (trimmed.length <= 4) {
    return '****';
  }
  return `****${trimmed.slice(-4).toUpperCase()}`;
}
