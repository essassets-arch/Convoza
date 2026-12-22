import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { maskPhoneNumber, shouldMaskPhoneForRole } from '@convoza/configuration';
import {
  ADMIN_ACCESS_COOKIE,
  WORKSPACE_ACCESS_COOKIE,
  parseCookieHeader,
} from '../../common/security/cookie-auth.util';

const resolvedSocketOrigins = (
  process.env.ALLOWED_ORIGINS ||
  process.env.CORS_ORIGINS ||
  'https://convoza.emperorsmartsolutions.com,http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:4000'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

@WebSocketGateway({
  cors: {
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => {
      if (!origin || resolvedSocketOrigins.includes(origin) || process.env.NODE_ENV !== 'production') {
        return cb(null, true);
      }
      return cb(new Error('WebSocket origin blocked by CONVOZA security policy'), false);
    },
    credentials: true,
  },
  maxHttpBufferSize: 32 * 1024, // 32 KB max frame payload guard
  namespace: '/inbox',
})
export class InboxGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(InboxGateway.name);
  private readonly socketBuckets = new Map<
    string,
    { count: number; resetAt: number; strikes: number }
  >();
  private readonly userSockets = new Map<string, Set<string>>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService
  ) {}

  private getJwtSecret(): string {
    if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL: JWT_SECRET must be set in production');
    }
    return 'dev-only-convoza-jwt-secret-not-for-prod';
  }

  private allowSocketEvent(client: Socket): boolean {
    const now = Date.now();
    const cur = this.socketBuckets.get(client.id);
    if (!cur || now >= cur.resetAt) {
      this.socketBuckets.set(client.id, {
        count: 1,
        resetAt: now + 10_000,
        strikes: cur?.strikes || 0,
      });
      return true;
    }
    cur.count += 1;
    if (cur.count > 25) {
      cur.strikes += 1;
      client.emit('error', {
        code: 'RATE_LIMITED',
        message: 'Too many real-time events. Please slow down.',
      });
      if (cur.strikes >= 5) {
        this.logger.warn(`Disconnecting abusive socket ${client.id} after 5 rate-limit strikes`);
        client.disconnect(true);
      }
      return false;
    }
    return true;
  }

  async handleConnection(client: Socket) {
    try {
      const cookies = parseCookieHeader(client.handshake.headers.cookie);
      const rawAuth =
        client.handshake.headers.authorization ||
        client.handshake.auth?.token ||
        cookies[WORKSPACE_ACCESS_COOKIE] ||
        cookies[ADMIN_ACCESS_COOKIE] ||
        '';

      if (!rawAuth) {
        client.disconnect(true);
        return;
      }

      const token = String(rawAuth).replace(/^Bearer\s+/i, '');
      const payload: any = this.jwtService.verify(token, {
        secret: this.getJwtSecret(),
      });

      if (payload.purpose) {
        client.disconnect(true);
        return;
      }

      if (payload.sid) {
        const session = await this.prisma.session.findUnique({
          where: { id: payload.sid },
          select: { id: true, revokedAt: true, expiresAt: true },
        });
        if (!session || session.revokedAt || session.expiresAt < new Date()) {
          client.disconnect(true);
          return;
        }
      }

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          memberships: {
            where: { isActive: true },
            include: { organization: { select: { id: true, maskAgentPhones: true } } },
          },
        },
      });

      if (!user || !user.isActive) {
        client.disconnect(true);
        return;
      }

      // Enforce max 6 concurrent sockets per userId (evict oldest if exceeded)
      let activeSet = this.userSockets.get(user.id);
      if (!activeSet) {
        activeSet = new Set();
        this.userSockets.set(user.id, activeSet);
      }
      if (activeSet.size >= 6) {
        const oldestSocketId = activeSet.values().next().value;
        if (oldestSocketId) {
          (this.server as any)?.sockets?.get?.(oldestSocketId)?.disconnect?.(true);
          activeSet.delete(oldestSocketId);
        }
      }
      activeSet.add(client.id);

      (client as any).user = user;

      // Join both base tenant room and role-scoped visibility room (full vs masked)
      const joinedOrgIds = new Set<string>();
      for (const m of user.memberships) {
        const orgId = m.organizationId;
        client.join(`org_${orgId}`);
        const shouldMask =
          !user.isSuperAdmin &&
          shouldMaskPhoneForRole(m.role, m.organization?.maskAgentPhones);
        client.join(shouldMask ? `org_${orgId}_masked` : `org_${orgId}_full`);
        joinedOrgIds.add(orgId);
      }

      // Super Admins inspecting a workspace often have 0 explicit membership rows;
      // mirror TenantGuard's organization resolution so they receive real-time events cleanly.
      if (user.isSuperAdmin) {
        const rawRequestedOrg =
          client.handshake.auth?.organizationId || client.handshake.query?.organizationId;
        const requestedOrgId =
          typeof rawRequestedOrg === 'string' ? rawRequestedOrg.trim() : '';

        if (requestedOrgId && !joinedOrgIds.has(requestedOrgId)) {
          const targetOrg = await this.prisma.organization.findUnique({
            where: { id: requestedOrgId },
            select: { id: true },
          });
          if (targetOrg) {
            client.join(`org_${targetOrg.id}`);
            client.join(`org_${targetOrg.id}_full`);
            joinedOrgIds.add(targetOrg.id);
          }
        }

        if (joinedOrgIds.size === 0) {
          const fallbackOrg = await this.prisma.organization.findFirst({
            orderBy: { createdAt: 'asc' },
            select: { id: true },
          });
          if (fallbackOrg) {
            client.join(`org_${fallbackOrg.id}`);
            client.join(`org_${fallbackOrg.id}_full`);
            joinedOrgIds.add(fallbackOrg.id);
          }
        }
      }

      this.logger.log(
        `WebSocket client connected: user=${user.email}, socket=${client.id}, orgRooms=${joinedOrgIds.size}`
      );
    } catch (err: any) {
      this.logger.warn(`WebSocket connection rejected: ${err.message}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.socketBuckets.delete(client.id);
    const user = (client as any).user;
    if (user?.id) {
      const set = this.userSockets.get(user.id);
      if (set) {
        set.delete(client.id);
        if (set.size === 0) this.userSockets.delete(user.id);
      }
    }
    this.logger.log(`WebSocket client disconnected: socket=${client.id}`);
  }

  @SubscribeMessage('org:join')
  async handleOrgJoin(client: Socket, data: { organizationId?: string }) {
    if (!this.allowSocketEvent(client)) return;
    const user = (client as any).user;
    const orgId = typeof data?.organizationId === 'string' ? data.organizationId.trim() : '';
    if (!user || !orgId) return;

    const membership = user.memberships?.find((m: any) => m.organizationId === orgId);
    if (membership) {
      client.join(`org_${orgId}`);
      const shouldMask =
        !user.isSuperAdmin &&
        shouldMaskPhoneForRole(membership.role, membership.organization?.maskAgentPhones);
      client.join(shouldMask ? `org_${orgId}_masked` : `org_${orgId}_full`);
      return;
    }

    if (user.isSuperAdmin) {
      const targetOrg = await this.prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true },
      });
      if (targetOrg) {
        client.join(`org_${targetOrg.id}`);
        client.join(`org_${targetOrg.id}_full`);
      }
    }
  }

  @SubscribeMessage('agent:typing')
  handleAgentTyping(client: Socket, data: { organizationId: string; conversationId: string }) {
    if (!this.allowSocketEvent(client)) return;
    const user = (client as any).user;
    if (!user || !data?.organizationId || !data?.conversationId) return;
    const isMember = user.memberships?.some(
      (m: any) => m.organizationId === data.organizationId
    );
    if (!isMember && !user.isSuperAdmin) return;

    client.to(`org_${data.organizationId}`).emit('agent:typing', {
      conversationId: data.conversationId,
      agentName: user.name,
      agentId: user.id,
    });
  }

  private maskPayloadContact(payload: any) {
    if (!payload || typeof payload !== 'object') return payload;
    if (payload.contact && typeof payload.contact.phone === 'string') {
      return {
        ...payload,
        contact: {
          ...payload.contact,
          phone: maskPhoneNumber(payload.contact.phone),
        },
      };
    }
    return payload;
  }

  broadcastNewMessage(organizationId: string, message: any) {
    this.server.to(`org_${organizationId}_full`).emit('message:new', message);
    this.server
      .to(`org_${organizationId}_masked`)
      .emit('message:new', this.maskPayloadContact(message));
  }

  broadcastMessageStatus(organizationId: string, statusEvent: any) {
    this.server.to(`org_${organizationId}`).emit('message:status', statusEvent);
  }

  broadcastConversationUpdate(organizationId: string, conversation: any) {
    this.server.to(`org_${organizationId}_full`).emit('conversation:update', conversation);
    this.server
      .to(`org_${organizationId}_masked`)
      .emit('conversation:update', this.maskPayloadContact(conversation));
  }

  broadcastIncomingCall(organizationId: string, callEvent: any) {
    this.server.to(`org_${organizationId}_full`).emit('call:incoming', callEvent);
    this.server
      .to(`org_${organizationId}_masked`)
      .emit('call:incoming', this.maskPayloadContact(callEvent));
  }

  broadcastCallStatus(organizationId: string, callStatus: any) {
    this.server.to(`org_${organizationId}`).emit('call:status', callStatus);
  }

  broadcastBotHandoff(organizationId: string, handoffEvent: any) {
    this.server.to(`org_${organizationId}`).emit('bot:handoff', handoffEvent);
  }
}
