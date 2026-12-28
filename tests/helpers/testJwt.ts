import { SignJWT, exportJWK, generateKeyPair, type JWK, type KeyLike } from 'jose';
import { __configureJwksFetcherForTests } from '../../functions/lib/auth';
import type { Env } from '../../functions/lib/env';

export const TEST_PROJECT_ID = 'project-water-test';
export const TEST_KID = 'test-rsa-key-1';

export interface TestAuthFixture {
  privateKey: KeyLike;
  publicJwk: JWK;
  signToken: (claims: {
    sub: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    aud?: string;
    iss?: string;
    expOffsetSec?: number;
    iatOffsetSec?: number;
    kid?: string;
  }) => Promise<string>;
  getJwksFetchCount: () => number;
  reset: () => void;
}

export async function createTestAuthFixture(): Promise<TestAuthFixture> {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const publicJwk = await exportJWK(publicKey);
  publicJwk.kid = TEST_KID;
  publicJwk.use = 'sig';
  publicJwk.alg = 'RS256';

  let fetchCount = 0;
  __configureJwksFetcherForTests(async () => {
    fetchCount++;
    return new Response(JSON.stringify({ keys: [publicJwk] }), {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'public, max-age=3600',
      },
    });
  });

  const signToken: TestAuthFixture['signToken'] = async (claims) => {
    const nowSec = Math.floor(Date.now() / 1000);
    const iat = nowSec + (claims.iatOffsetSec ?? -5);
    const exp = nowSec + (claims.expOffsetSec ?? 3600);
    return new SignJWT({
      email: claims.email ?? 'user@demo.invalid',
      email_verified: claims.email_verified ?? true,
      name: claims.name ?? 'Test User',
      auth_time: iat,
    })
      .setProtectedHeader({ alg: 'RS256', kid: claims.kid ?? TEST_KID, typ: 'JWT' })
      .setSubject(claims.sub)
      .setIssuer(claims.iss ?? `https://securetoken.google.com/${TEST_PROJECT_ID}`)
      .setAudience(claims.aud ?? TEST_PROJECT_ID)
      .setIssuedAt(iat)
      .setExpirationTime(exp)
      .sign(privateKey);
  };

  return {
    privateKey,
    publicJwk,
    signToken,
    getJwksFetchCount: () => fetchCount,
    reset: () => __configureJwksFetcherForTests(null),
  };
}

export function makeEnv(db: D1Database): Env {
  return {
    DB: db,
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    PILOT_SUPPLIER_ID: 'SUP-BGP-01',
    ALLOWED_ORIGINS: 'http://localhost:5173,http://localhost:8788',
    AUDIT_IP_SALT: 'test-audit-salt-0123456789abcdef',
  };
}

export function makeContext(
  request: Request,
  env: Env,
  params: Record<string, string> = {}
): EventContext<Env, string, Record<string, unknown>> {
  return {
    request,
    env,
    params,
    data: { requestId: `req-${crypto.randomUUID().slice(0, 12)}`, startedAt: Date.now() },
    functionPath: '',
    next: async () => new Response('not found', { status: 404 }),
    waitUntil: () => {},
    passThroughOnException: () => {},
  } as unknown as EventContext<Env, string, Record<string, unknown>>;
}

export function jsonReq(
  url: string,
  opts: { method?: string; token?: string; body?: unknown; idemKey?: string; headers?: Record<string, string> } = {}
): Request {
  const headers = new Headers(opts.headers ?? {});
  if (opts.token) headers.set('authorization', `Bearer ${opts.token}`);
  if (opts.idemKey) headers.set('idempotency-key', opts.idemKey);
  let body: string | undefined;
  if (opts.body !== undefined) {
    headers.set('content-type', 'application/json');
    body = JSON.stringify(opts.body);
  }
  return new Request(url, {
    method: opts.method ?? (body ? 'POST' : 'GET'),
    headers,
    body,
  });
}
