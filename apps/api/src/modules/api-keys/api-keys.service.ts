import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as net from 'net';
import { PrismaService } from '../../prisma/prisma.service';
import { SecurityAuditService } from '../../common/security/security-audit.service';
import {
  ALL_API_KEY_SCOPES,
  ApiKeyScope,
  SecurityAuditAction,
} from '@convoza/shared-types';
import { CreateScopedApiKeyDto } from '../auth/dto/auth.dto';

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly securityAudit: SecurityAuditService
  ) {}

  async getApiKeys(organizationId: string) {
    return this.prisma.apiKey.findMany({
      where: { organizationId },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        allowedIps: true,
        rateLimitPerMin: true,
        isActive: true,
        lastUsedAt: true,
        lastUsedIp: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createApiKey(
    organizationId: string,
    dto: CreateScopedApiKeyDto | string,
    actorUserId?: string,
    clientIp?: string
  ) {
    const normalizedDto: CreateScopedApiKeyDto =
      typeof dto === 'string' ? { name: dto } : dto || { name: 'API Token' };

    const validScopeSet = new Set<string>(ALL_API_KEY_SCOPES);
    const requestedScopes =
      Array.isArray(normalizedDto.scopes) && normalizedDto.scopes.length > 0
        ? normalizedDto.scopes.filter((s) => validScopeSet.has(s))
        : [
            ApiKeyScope.MESSAGES_SEND,
            ApiKeyScope.CONTACTS_READ,
            ApiKeyScope.TEMPLATES_READ,
          ];

    if (requestedScopes.length === 0) {
      throw new BadRequestException('Select at least one valid permission scope for the API key');
    }

    const allowedIps: string[] = [];
    for (const rawIp of normalizedDto.allowedIps || []) {
      const cleaned = String(rawIp || '').trim();
      if (!cleaned) continue;
      const [ipPart, cidrPart] = cleaned.split('/');
      if (!net.isIP(ipPart) || (cidrPart !== undefined && (Number(cidrPart) < 0 || Number(cidrPart) > 32))) {
        throw new BadRequestException(`Invalid IP or CIDR entry: ${cleaned}`);
      }
      allowedIps.push(cleaned);
    }

    const expiresAt = normalizedDto.expiresInDays
      ? new Date(Date.now() + normalizedDto.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

    const rawSecret = crypto.randomBytes(32).toString('hex');
    const keyPrefix = `cvz_live_${rawSecret.slice(0, 8)}`;
    const fullKey = `${keyPrefix}_${rawSecret.slice(8)}`;
    const hashedSecret = crypto.createHash('sha256').update(fullKey).digest('hex');

    const record = await this.prisma.apiKey.create({
      data: {
        organizationId,
        name: (normalizedDto.name || 'API Token').trim(),
        keyPrefix,
        hashedSecret,
        scopes: requestedScopes,
        allowedIps,
        rateLimitPerMin: normalizedDto.rateLimitPerMin || 120,
        expiresAt,
      },
    });

    await this.securityAudit.record({
      action: SecurityAuditAction.API_KEY_CREATED,
      resource: 'ApiKey',
      resourceId: record.id,
      organizationId,
      userId: actorUserId,
      ipAddress: clientIp,
      metadata: {
        name: record.name,
        keyPrefix: record.keyPrefix,
        scopes: requestedScopes,
        allowedIpsCount: allowedIps.length,
        expiresAt: expiresAt?.toISOString() || null,
      },
    });

    return {
      id: record.id,
      name: record.name,
      keyPrefix: record.keyPrefix,
      scopes: record.scopes,
      allowedIps: record.allowedIps,
      rateLimitPerMin: record.rateLimitPerMin,
      expiresAt: record.expiresAt,
      apiKey: fullKey, // Returned ONLY once at creation
      createdAt: record.createdAt,
    };
  }

  async revokeApiKey(
    organizationId: string,
    id: string,
    actorUserId?: string,
    clientIp?: string
  ) {
    const key = await this.prisma.apiKey.findFirst({
      where: { id, organizationId },
    });

    if (!key) {
      throw new NotFoundException('API Key not found');
    }

    await this.prisma.apiKey.delete({ where: { id } });

    await this.securityAudit.record({
      action: SecurityAuditAction.API_KEY_REVOKED,
      resource: 'ApiKey',
      resourceId: id,
      organizationId,
      userId: actorUserId,
      ipAddress: clientIp,
      metadata: { name: key.name, keyPrefix: key.keyPrefix },
    });

    return { success: true, message: 'API Key revoked' };
  }
}
