import * as crypto from 'crypto';
import { Request, Response } from 'express';

export const WORKSPACE_ACCESS_COOKIE = 'cvz_access';
export const WORKSPACE_REFRESH_COOKIE = 'cvz_refresh';
export const ADMIN_ACCESS_COOKIE = 'cvz_admin_access';
export const ADMIN_REFRESH_COOKIE = 'cvz_admin_refresh';
export const CSRF_COOKIE_NAME = 'cvz_csrf';

export type AuthSurface = 'workspace' | 'admin';

export function resolveAuthSurface(req: Request): AuthSurface {
  const headerSurface = String(req.headers['x-auth-surface'] || '').toLowerCase();
  if (headerSurface === 'admin') return 'admin';
  const url = req.originalUrl || req.url || '';
  if (url.startsWith('/api/v1/admin')) return 'admin';
  return 'workspace';
}

function getCsrfSigningSecret(): string {
  return (
    process.env.CSRF_SECRET ||
    process.env.JWT_SECRET ||
    'convoza-csrf-dev-only-secret-change-in-prod'
  );
}

export function generateSignedCsrfToken(): string {
  const nonce = crypto.randomBytes(24).toString('hex');
  const sig = crypto.createHmac('sha256', getCsrfSigningSecret()).update(nonce).digest('hex');
  return `${nonce}.${sig}`;
}

export function verifySignedCsrfToken(cookieToken?: string, headerToken?: string): boolean {
  if (!cookieToken || !headerToken) return false;
  if (cookieToken.length > 256 || headerToken.length > 256) return false;

  try {
    const cookieBuf = Buffer.from(cookieToken, 'utf8');
    const headerBuf = Buffer.from(headerToken, 'utf8');
    if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
      return false;
    }
  } catch {
    return false;
  }

  const parts = cookieToken.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  const expectedSig = crypto
    .createHmac('sha256', getCsrfSigningSecret())
    .update(parts[0])
    .digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(expectedSig, 'utf8'),
      Buffer.from(parts[1], 'utf8')
    );
  } catch {
    return false;
  }
}

export function setAuthCookies(
  res: Response,
  surface: AuthSurface,
  accessToken: string,
  refreshToken: string,
  accessMaxAgeMs = 15 * 60 * 1000,
  refreshMaxAgeMs = 7 * 24 * 60 * 60 * 1000
): string {
  const isProd = process.env.NODE_ENV === 'production';
  const sameSite: 'lax' | 'strict' = surface === 'admin' ? 'strict' : 'lax';
  const accessName = surface === 'admin' ? ADMIN_ACCESS_COOKIE : WORKSPACE_ACCESS_COOKIE;
  const refreshName = surface === 'admin' ? ADMIN_REFRESH_COOKIE : WORKSPACE_REFRESH_COOKIE;

  res.cookie(accessName, accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite,
    path: '/',
    maxAge: accessMaxAgeMs,
  });

  res.cookie(refreshName, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite,
    path: '/api/v1/auth',
    maxAge: refreshMaxAgeMs,
  });

  const csrfToken = generateSignedCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: refreshMaxAgeMs,
  });

  return csrfToken;
}

export function clearAuthCookies(res: Response, surface?: AuthSurface): void {
  const isProd = process.env.NODE_ENV === 'production';
  const targets: AuthSurface[] = surface ? [surface] : ['workspace', 'admin'];

  for (const s of targets) {
    const sameSite: 'lax' | 'strict' = s === 'admin' ? 'strict' : 'lax';
    const accessName = s === 'admin' ? ADMIN_ACCESS_COOKIE : WORKSPACE_ACCESS_COOKIE;
    const refreshName = s === 'admin' ? ADMIN_REFRESH_COOKIE : WORKSPACE_REFRESH_COOKIE;

    res.clearCookie(accessName, {
      httpOnly: true,
      secure: isProd,
      sameSite,
      path: '/',
    });
    res.clearCookie(refreshName, {
      httpOnly: true,
      secure: isProd,
      sameSite,
      path: '/api/v1/auth',
    });
  }
}

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const rawVal = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}
