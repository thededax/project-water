import { createLocalJWKSet, decodeProtectedHeader, jwtVerify, type JSONWebKeySet, type JWTPayload } from 'jose';
import type { Env } from './env';
import { ApiError } from './http';

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const DEFAULT_CACHE_MAX_AGE_MS = 3600_000;
const UNKNOWN_KID_COOLDOWN_MS = 60_000;

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  authTime?: number;
  issuedAt: number;
  expiresAt: number;
}

interface JwksCacheEntry {
  jwks: JSONWebKeySet;
  keySet: ReturnType<typeof createLocalJWKSet>;
  kids: Set<string>;
  expiresAtMs: number;
}

let jwksCache: JwksCacheEntry | null = null;
let inFlightFetch: Promise<JwksCacheEntry> | null = null;
let lastUnknownKidRefreshMs = 0;

/**
 * Custom fetch function injectable ONLY via internal test helper for real RS256 JWKS verification in unit tests.
 */
let jwksFetcher: (url: string) => Promise<Response> = (url) => fetch(url);

export function __configureJwksFetcherForTests(fetcher: ((url: string) => Promise<Response>) | null): void {
  jwksFetcher = fetcher ?? ((url) => fetch(url));
  jwksCache = null;
  inFlightFetch = null;
  lastUnknownKidRefreshMs = 0;
}

function parseMaxAgeMs(cacheControl: string | null): number {
  if (!cacheControl) return DEFAULT_CACHE_MAX_AGE_MS;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_CACHE_MAX_AGE_MS;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return 60_000;
  return Math.min(seconds * 1000, 24 * 3600_000);
}

async function fetchJwks(): Promise<JwksCacheEntry> {
  if (inFlightFetch) return inFlightFetch;
  inFlightFetch = (async () => {
    const res = await jwksFetcher(GOOGLE_JWKS_URL);
    if (!res.ok) {
      throw new ApiError(503, 'AUTH_PROVIDER_UNAVAILABLE', 'Unable to verify authentication keys');
    }
    const body = (await res.json()) as JSONWebKeySet;
    if (!body || !Array.isArray(body.keys) || body.keys.length === 0) {
      throw new ApiError(503, 'AUTH_PROVIDER_UNAVAILABLE', 'Invalid authentication key set');
    }
    const kids = new Set<string>();
    for (const key of body.keys) {
      if (typeof key.kid === 'string') kids.add(key.kid);
    }
    const maxAgeMs = parseMaxAgeMs(res.headers.get('cache-control'));
    const entry: JwksCacheEntry = {
      jwks: body,
      keySet: createLocalJWKSet(body),
      kids,
      expiresAtMs: Date.now() + maxAgeMs,
    };
    jwksCache = entry;
    return entry;
  })().finally(() => {
    inFlightFetch = null;
  });
  return inFlightFetch;
}

async function getKeySetForKid(kid: string): Promise<ReturnType<typeof createLocalJWKSet>> {
  const now = Date.now();
  if (jwksCache && now < jwksCache.expiresAtMs && jwksCache.kids.has(kid)) {
    return jwksCache.keySet;
  }
  if (jwksCache && !jwksCache.kids.has(kid)) {
    if (now - lastUnknownKidRefreshMs < UNKNOWN_KID_COOLDOWN_MS) {
      throw new ApiError(401, 'INVALID_TOKEN', 'Unknown signing key');
    }
    lastUnknownKidRefreshMs = now;
  }
  const fresh = await fetchJwks();
  if (!fresh.kids.has(kid)) {
    throw new ApiError(401, 'INVALID_TOKEN', 'Unknown signing key');
  }
  return fresh.keySet;
}

function extractBearerToken(request: Request): string {
  const header = request.headers.get('authorization');
  if (!header || !header.startsWith('Bearer ')) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Missing or invalid Authorization header');
  }
  const token = header.slice(7).trim();
  if (!token || token.length > 4096) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Invalid bearer token');
  }
  return token;
}

export async function verifyFirebaseRequest(request: Request, env: Pick<Env, 'FIREBASE_PROJECT_ID'>): Promise<VerifiedFirebaseToken> {
  const projectId = env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) {
    throw new ApiError(503, 'AUTH_NOT_CONFIGURED', 'Authentication project is not configured');
  }
  const token = extractBearerToken(request);

  let header: ReturnType<typeof decodeProtectedHeader>;
  try {
    header = decodeProtectedHeader(token);
  } catch {
    throw new ApiError(401, 'INVALID_TOKEN', 'Malformed JWT header');
  }

  if (header.alg !== 'RS256') {
    throw new ApiError(401, 'INVALID_TOKEN', 'Unsupported JWT algorithm');
  }
  if (!header.kid || typeof header.kid !== 'string') {
    throw new ApiError(401, 'INVALID_TOKEN', 'Missing JWT key identifier');
  }

  const keySet = await getKeySetForKid(header.kid);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  let payload: JWTPayload;
  try {
    const verified = await jwtVerify(token, keySet, {
      algorithms: ['RS256'],
      issuer: expectedIssuer,
      audience: projectId,
      clockTolerance: 30,
    });
    payload = verified.payload;
  } catch {
    throw new ApiError(401, 'INVALID_TOKEN', 'Token verification failed');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid token subject');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid token issued-at time');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) {
    throw new ApiError(401, 'INVALID_TOKEN', 'Token expired');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 60) {
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid token auth_time');
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;
  const name = typeof payload.name === 'string' ? payload.name.trim() : undefined;

  return {
    uid: payload.sub,
    email,
    emailVerified,
    name,
    authTime: typeof payload.auth_time === 'number' ? payload.auth_time : undefined,
    issuedAt: payload.iat,
    expiresAt: payload.exp,
  };
}
