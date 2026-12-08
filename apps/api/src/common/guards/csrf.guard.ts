import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Request } from 'express';
import {
  WORKSPACE_ACCESS_COOKIE,
  WORKSPACE_REFRESH_COOKIE,
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  CSRF_COOKIE_NAME,
  verifySignedCsrfToken,
} from '../security/cookie-auth.util';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const CSRF_EXEMPT_PREFIXES = [
  '/api/v1/webhooks/',
  '/api/v1/connectors/inbound/',
  '/api/v1/public/',
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
  '/api/v1/auth/2fa/verify-login',
];

@Injectable()
export class CsrfGuard implements CanActivate {
  private getAllowedOrigins(): Set<string> {
    const raw =
      process.env.ALLOWED_ORIGINS ||
      'https://convoza.emperorsmartsolutions.com,http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:4000';
    return new Set(
      raw
        .split(',')
        .map((o) => o.trim().replace(/\/$/, '').toLowerCase())
        .filter(Boolean)
    );
  }

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<Request>();
    const method = (req.method || 'GET').toUpperCase();

    if (SAFE_METHODS.has(method)) return true;

    const url = (req.originalUrl || req.url || '').split('?')[0];
    if (CSRF_EXEMPT_PREFIXES.some((prefix) => url.startsWith(prefix))) {
      return true;
    }

    // Explicit header-authenticated calls (x-api-key or Authorization: Bearer) cannot be forged by cross-site forms/cookies
    const authHeader = String(req.headers['authorization'] || '');
    const apiKeyHeader = String(req.headers['x-api-key'] || '');
    if (authHeader.startsWith('Bearer ') || apiKeyHeader.startsWith('cvz_')) {
      return true;
    }

    const cookies = (req as any).cookies || {};
    const hasSessionCookie = Boolean(
      cookies[WORKSPACE_ACCESS_COOKIE] ||
        cookies[WORKSPACE_REFRESH_COOKIE] ||
        cookies[ADMIN_ACCESS_COOKIE] ||
        cookies[ADMIN_REFRESH_COOKIE]
    );

    if (!hasSessionCookie) {
      return true;
    }

    // 1. Validate Origin (or Referer fallback) against strict ALLOWED_ORIGINS
    const allowedOrigins = this.getAllowedOrigins();
    const originHeader = String(req.headers['origin'] || '').trim().replace(/\/$/, '').toLowerCase();
    const refererHeader = String(req.headers['referer'] || '').trim();

    let requestOrigin = originHeader;
    if (!requestOrigin && refererHeader) {
      try {
        requestOrigin = new URL(refererHeader).origin.toLowerCase();
      } catch {
        requestOrigin = '';
      }
    }

    if (
      process.env.NODE_ENV === 'production' &&
      (!requestOrigin || !allowedOrigins.has(requestOrigin))
    ) {
      throw new ForbiddenException('Cross-origin state mutation blocked by security policy.');
    }

    if (requestOrigin && !allowedOrigins.has(requestOrigin) && process.env.NODE_ENV !== 'development') {
      throw new ForbiddenException('Untrusted request origin blocked by CSRF policy.');
    }

    // 2. Validate Signed Double-Submit CSRF Token (`cvz_csrf` cookie === `x-csrf-token` header)
    const cookieCsrf = String(cookies[CSRF_COOKIE_NAME] || '');
    const headerCsrf = String(req.headers['x-csrf-token'] || '');

    if (!verifySignedCsrfToken(cookieCsrf, headerCsrf)) {
      throw new ForbiddenException(
        'Missing or invalid security verification token (CSRF). Please refresh the page and try again.'
      );
    }

    return true;
  }
}
