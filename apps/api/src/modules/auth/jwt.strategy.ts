import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ADMIN_ACCESS_COOKIE,
  WORKSPACE_ACCESS_COOKIE,
  resolveAuthSurface,
  parseCookieHeader,
} from '../../common/security/cookie-auth.util';

function extractJwtFromBearerOrCookie(req: Request): string | null {
  const bearer = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
  if (bearer) return bearer;

  const cookies =
    (req as any).cookies && Object.keys((req as any).cookies).length > 0
      ? (req as any).cookies
      : parseCookieHeader(req.headers.cookie);

  const surface = resolveAuthSurface(req);
  if (surface === 'admin') {
    return cookies[ADMIN_ACCESS_COOKIE] || cookies[WORKSPACE_ACCESS_COOKIE] || null;
  }
  return cookies[WORKSPACE_ACCESS_COOKIE] || cookies[ADMIN_ACCESS_COOKIE] || null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    const jwtSecret =
      process.env.JWT_SECRET ||
      (process.env.NODE_ENV === 'production'
        ? (() => {
            throw new Error('FATAL: JWT_SECRET must be defined in production');
          })()
        : 'dev-only-convoza-jwt-secret-not-for-prod');

    super({
      jwtFromRequest: extractJwtFromBearerOrCookie,
      ignoreExpiration: false,
      secretOrKey: jwtSecret,
    });
  }

  async validate(payload: { sub: string; email: string; sid?: string; iat?: number; purpose?: string }) {
    if (payload.purpose) {
      throw new UnauthorizedException('Temporary verification token cannot be used for API access');
    }
    if (payload.sid) {
      const session = await this.prisma.session.findUnique({
        where: { id: payload.sid },
        select: { id: true, expiresAt: true, revokedAt: true, lastActiveAt: true },
      });
      if (!session || session.revokedAt || session.expiresAt < new Date()) {
        throw new UnauthorizedException('Session has been signed out or expired');
      }

      // Throttle lastActiveAt DB writes to once every 2 minutes
      if (!session.lastActiveAt || Date.now() - session.lastActiveAt.getTime() > 120_000) {
        this.prisma.session
          .update({ where: { id: session.id }, data: { lastActiveAt: new Date() } })
          .catch(() => {});
      }
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatarUrl: true,
        isSuperAdmin: true,
        twoFactorEnabled: true,
        isActive: true,
        passwordChangedAt: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is invalid or deactivated');
    }

    // Reject tokens issued prior to a password reset (2s clock-skew allowance)
    if (user.passwordChangedAt && payload.iat) {
      const changedSec = Math.floor(user.passwordChangedAt.getTime() / 1000);
      if (payload.iat + 2 < changedSec) {
        throw new UnauthorizedException('Password was changed recently. Please sign in again.');
      }
    }

    return {
      ...user,
      currentSessionId: payload.sid || null,
    };
  }
}
