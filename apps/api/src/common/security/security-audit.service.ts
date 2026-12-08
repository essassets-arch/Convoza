import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SecurityAuditAction } from '@convoza/shared-types';

@Injectable()
export class SecurityAuditService {
  private readonly logger = new Logger(SecurityAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(params: {
    action: SecurityAuditAction | string;
    resource: string;
    resourceId?: string | null;
    userId?: string | null;
    organizationId?: string | null;
    ipAddress?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    // Strip any accidental secret fields before persisting
    const safeMeta: Record<string, unknown> = {};
    if (params.metadata && typeof params.metadata === 'object') {
      for (const [k, v] of Object.entries(params.metadata)) {
        const lower = k.toLowerCase();
        if (
          lower.includes('password') ||
          lower.includes('secret') ||
          lower.includes('token') ||
          lower.includes('apikey')
        ) {
          continue;
        }
        safeMeta[k] = v;
      }
    }

    try {
      await this.prisma.auditLog.create({
        data: {
          action: String(params.action),
          resource: params.resource,
          resourceId: params.resourceId || null,
          userId: params.userId && !params.userId.startsWith('apikey:') ? params.userId : null,
          organizationId: params.organizationId || null,
          ipAddress: params.ipAddress || null,
          metadata: safeMeta as any,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Audit log write skipped (${params.action}): ${err.message}`);
    }
  }
}
