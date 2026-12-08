import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisSecurityService } from '../security/redis-security.service';
import { SecurityAuditService } from '../security/security-audit.service';
import { API_KEY_SCOPES_KEY } from '../decorators';
import { ApiKeyScope, SecurityAuditAction, UserRole } from '@convoza/shared-types';

const API_KEY_FORBIDDEN_ROUTE_PREFIXES = [
  '/api/v1/auth',
  '/api/v1/admin',
  '/api/v1/api-keys',
  '/api/v1/billing',
];

export function inferRequiredApiKeyScope(method: string, urlPath: string): string | null {
  const m = method.toUpperCase();
  const p = urlPath.toLowerCase();

  if (p.includes('/messages') || p.includes('/inbox')) {
    return m === 'GET' ? ApiKeyScope.MESSAGES_READ : ApiKeyScope.MESSAGES_SEND;
  }
  if (p.includes('/contacts')) {
    return m === 'GET' ? ApiKeyScope.CONTACTS_READ : ApiKeyScope.CONTACTS_WRITE;
  }
  if (p.includes('/templates')) {
    return m === 'GET' ? ApiKeyScope.TEMPLATES_READ : ApiKeyScope.TEMPLATES_WRITE;
  }
  if (p.includes('/campaigns') || p.includes('/sequences')) {
    return ApiKeyScope.CAMPAIGNS_WRITE;
  }
  if (p.includes('/analytics')) {
    return ApiKeyScope.ANALYTICS_READ;
  }
  if (p.includes('/webhooks') || p.includes('/connectors')) {
    return ApiKeyScope.WEBHOOKS_MANAGE;
  }
  return null;
}

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
    private readonly redisSecurity: RedisSecurityService,
    private readonly securityAudit: SecurityAuditService
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const authHeader = (request.headers['authorization'] as string) || '';
    const apiKeyHeader = (request.headers['x-api-key'] as string) || '';
    const cleanUrl = String(request.originalUrl || request.url || '').split('?')[0];
    const method = String(request.method || 'GET').toUpperCase();
    const clientIp = this.redisSecurity.getTrustedClientIp(request);

    let rawApiKey = '';
    if (apiKeyHeader.startsWith('cvz_')) {
      rawApiKey = apiKeyHeader.trim();
    } else if (authHeader.startsWith('Bearer cvz_')) {
      rawApiKey = authHeader.slice(7).trim();
    }

    if (rawApiKey) {
      // 1. Block API keys from sensitive account/admin/key-management endpoints
      if (
        API_KEY_FORBIDDEN_ROUTE_PREFIXES.some((prefix) => cleanUrl.startsWith(prefix)) ||
        (cleanUrl.startsWith('/api/v1/organizations') && method !== 'GET')
      ) {
        throw new ForbiddenException(
          'API keys are restricted from account, billing, team, or key-management endpoints'
        );
      }

      const hashedSecret = crypto.createHash('sha256').update(rawApiKey).digest('hex');
      const apiKeyRecord = await this.prisma.apiKey.findFirst({
        where: { hashedSecret, isActive: true },
        include: { organization: true },
      });

      if (!apiKeyRecord) {
        await this.redisSecurity.consumePublicEndpointLimit(clientIp, response);
        throw new UnauthorizedException('Invalid or revoked API key');
      }

      if (apiKeyRecord.expiresAt && apiKeyRecord.expiresAt < new Date()) {
        throw new UnauthorizedException('API key has expired');
      }

      if (apiKeyRecord.organization.isSuspended) {
        throw new ForbiddenException(
          `Organization is suspended: ${apiKeyRecord.organization.suspensionReason || 'Contact support'}`
        );
      }

      // 2. Enforce optional IP / CIDR allowlist on this API key
      if (!this.redisSecurity.isIpAllowed(clientIp, apiKeyRecord.allowedIps || [])) {
        await this.securityAudit.record({
          action: SecurityAuditAction.API_KEY_SCOPE_DENIED,
          resource: 'ApiKey',
          resourceId: apiKeyRecord.id,
          organizationId: apiKeyRecord.organizationId,
          ipAddress: clientIp,
          metadata: { reason: 'IP_NOT_ALLOWLISTED', path: cleanUrl },
        });
        throw new ForbiddenException('Client IP is not permitted for this API key');
      }

      // 3. Enforce per-key rate limit
      await this.redisSecurity.consumeApiKeyQuota(
        apiKeyRecord.id,
        apiKeyRecord.rateLimitPerMin || 120,
        response
      );

      // 4. Enforce explicit or inferred least-privilege scopes
      const explicitScopes =
        this.reflector.getAllAndOverride<string[]>(API_KEY_SCOPES_KEY, [
          context.getHandler(),
          context.getClass(),
        ]) || [];
      const inferredScope = inferRequiredApiKeyScope(method, cleanUrl);
      const requiredScopes =
        explicitScopes.length > 0
          ? explicitScopes
          : inferredScope
            ? [inferredScope]
            : [];

      const grantedScopes = Array.isArray(apiKeyRecord.scopes) ? apiKeyRecord.scopes : [];
      if (
        requiredScopes.length > 0 &&
        !grantedScopes.includes('*') &&
        !requiredScopes.every((reqScope) => grantedScopes.includes(reqScope))
      ) {
        await this.securityAudit.record({
          action: SecurityAuditAction.API_KEY_SCOPE_DENIED,
          resource: 'ApiKey',
          resourceId: apiKeyRecord.id,
          organizationId: apiKeyRecord.organizationId,
          ipAddress: clientIp,
          metadata: { requiredScopes, grantedScopes, path: cleanUrl },
        });
        throw new ForbiddenException(
          `API key lacks required permission scope: ${requiredScopes.join(', ')}`
        );
      }

      // Async non-blocking lastUsedAt + lastUsedIp update
      this.prisma.apiKey
        .update({
          where: { id: apiKeyRecord.id },
          data: { lastUsedAt: new Date(), lastUsedIp: clientIp },
        })
        .catch(() => {});

      request.isApiKeyAuth = true;
      request.apiKeyScopes = grantedScopes;
      request.organization = apiKeyRecord.organization;
      request.membership = {
        role: UserRole.AGENT,
        organizationId: apiKeyRecord.organizationId,
      };
      request.user = {
        id: `apikey:${apiKeyRecord.id}`,
        email: `api-key@${apiKeyRecord.organization.slug}`,
        name: `API Key (${apiKeyRecord.name})`,
        isSuperAdmin: false,
        isActive: true,
      };
      return true;
    }

    let activated = false;
    try {
      activated = (await super.canActivate(context)) as boolean;
    } catch (err) {
      await this.redisSecurity.consumePublicEndpointLimit(clientIp, response);
      throw err;
    }
    if (activated && request.user?.id) {
      const isHeavy =
        cleanUrl.includes('/export') ||
        cleanUrl.includes('/ai-agent/test') ||
        (cleanUrl.includes('/campaigns') && method === 'POST');
      const cost = isHeavy ? 10 : method === 'GET' ? 1 : 2;
      await this.redisSecurity.consumeAuthenticatedApiPoints(request.user.id, cost, response);
    }
    return activated;
  }

  handleRequest(err: any, user: any) {
    if (err || !user) {
      throw err || new UnauthorizedException('Authentication session is invalid or expired');
    }
    return user;
  }
}
