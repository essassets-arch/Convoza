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

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim())
      : true,
    credentials: true,
  },
  namespace: '/inbox',
})
export class InboxGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(InboxGateway.name);
  private readonly socketBuckets = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService
  ) {}

  private allowSocketEvent(socketId: string): boolean {
    const now = Date.now();
    const cur = this.socketBuckets.get(socketId);
    if (!cur || now >= cur.resetAt) {
      this.socketBuckets.set(socketId, { count: 1, resetAt: now + 10_000 });
      return true;
    }
    cur.count += 1;
    return cur.count <= 30;
  }

  async handleConnection(client: Socket) {
    try {
      const authHeader = client.handshake.headers.authorization || client.handshake.auth?.token;
      if (!authHeader) {
        client.disconnect();
        return;
      }

      const token = authHeader.replace(/^Bearer\s+/i, '');
      const payload = this.jwtService.verify(token, {
        secret: process.env.JWT_SECRET || 'super-secret-convoza-jwt-access-token-key-2026',
      });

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
        client.disconnect();
        return;
      }

      (client as any).user = user;

      // Join both base tenant room and role-scoped visibility room (full vs masked)
      for (const m of user.memberships) {
        const orgId = m.organizationId;
        client.join(`org_${orgId}`);
        const shouldMask =
          !user.isSuperAdmin &&
          shouldMaskPhoneForRole(m.role, m.organization?.maskAgentPhones);
        client.join(shouldMask ? `org_${orgId}_masked` : `org_${orgId}_full`);
      }

      this.logger.log(`WebSocket client connected: user=${user.email}, socket=${client.id}`);
    } catch (err: any) {
      this.logger.warn(`WebSocket connection rejected: ${err.message}`);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.socketBuckets.delete(client.id);
    this.logger.log(`WebSocket client disconnected: socket=${client.id}`);
  }

  @SubscribeMessage('agent:typing')
  handleAgentTyping(client: Socket, data: { organizationId: string; conversationId: string }) {
    if (!this.allowSocketEvent(client.id)) return;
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
