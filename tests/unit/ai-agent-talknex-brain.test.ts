import { AiAgentService } from '../../apps/api/src/modules/ai-agent/ai-agent.service';
import { AiProviderMode } from '../../packages/shared-types/src';

describe('AiAgentService — TalkNex Unified AI Brain integration', () => {
  function createMocks(overrides: Partial<any> = {}) {
    const prisma: any = {
      aiAgentConfig: {
        upsert: jest.fn().mockResolvedValue({
          id: 'cfg-1',
          organizationId: 'org-1',
          isEnabled: true,
          providerMode: AiProviderMode.TALKNEX_BRAIN,
          endpointUrl: null,
          modelName: 'convoza-llm-v1',
          systemPrompt: 'Helpful assistant',
          temperature: 0.3,
          handoffKeywords: ['human', 'manager'],
          handoffMessage: 'Connecting you with a specialist right away.',
          replyIn24hWindowOnly: true,
          transcribeVoiceNotes: false,
          totalRepliesCount: 0,
          ...overrides.config,
        }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'cfg-1',
          organizationId: 'org-1',
          isEnabled: true,
          providerMode: AiProviderMode.TALKNEX_BRAIN,
          handoffKeywords: ['human'],
          handoffMessage: 'Connecting you with a specialist right away.',
          replyIn24hWindowOnly: true,
          ...overrides.config,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      knowledgeSnippet: {
        findMany: jest.fn().mockResolvedValue([
          {
            title: 'Fallback Policy',
            content: 'Our support hours are 9 AM to 7 PM IST.',
            category: 'FAQ',
          },
        ]),
      },
      organization: {
        findUnique: jest.fn().mockResolvedValue({ id: 'org-1', name: 'Emperor Smart Solutions' }),
      },
      conversation: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'conv-1',
          aiBotPaused: false,
          customerWindowExpiresAt: new Date(Date.now() + 3600_000),
          ...overrides.conversation,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      message: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'msg-1', body: 'ok' }),
      },
      phoneNumber: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      systemSetting: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    const inboxGateway: any = {
      broadcastBotHandoff: jest.fn(),
      broadcastNewMessage: jest.fn(),
    };
    const talknexBridge: any = {
      generateChatReplyViaTalkNex: jest.fn().mockResolvedValue({
        reply: 'Your order #1042 has been dispatched via BlueDart!',
        agentId: 'agent-1',
        agentName: 'Riya',
        languageDetected: 'en-IN',
        matchedSources: ['Shipping Policy'],
        ragSource: 'redis_cache',
        toolsExecuted: [{ toolName: 'check_order_status', ok: true, durationMs: 112 }],
        handoffTriggered: false,
        latencyMs: 285,
      }),
      ...overrides.bridge,
    };

    return { prisma, inboxGateway, talknexBridge };
  }

  it('delegates WhatsApp chat replies to TalkNex Unified Brain when providerMode is TALKNEX_BRAIN', async () => {
    const { prisma, inboxGateway, talknexBridge } = createMocks();
    const svc = new AiAgentService(prisma, inboxGateway, talknexBridge);

    const res = await svc.generateReply('org-1', {
      message: 'Where is my order #1042?',
      conversationId: 'conv-1',
      contact: { id: 'c-1', name: 'Rahul', phone: '+919876543210' },
    });

    expect(talknexBridge.generateChatReplyViaTalkNex).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({
        message: 'Where is my order #1042?',
        contactPhone: '+919876543210',
        conversationId: 'conv-1',
      })
    );
    expect(res.providerUsed).toBe('TALKNEX_BRAIN (Riya)');
    expect(res.reply).toContain('#1042');
    expect((res as any).toolsExecuted).toHaveLength(1);
  });

  it('triggers aiBotPaused and broadcasts bot:handoff when TalkNex Brain escalates', async () => {
    const { prisma, inboxGateway, talknexBridge } = createMocks({
      bridge: {
        generateChatReplyViaTalkNex: jest.fn().mockResolvedValue({
          reply: 'Connecting you with a specialist now.',
          agentId: 'agent-1',
          agentName: 'Riya',
          languageDetected: 'en-IN',
          matchedSources: [],
          toolsExecuted: [],
          handoffTriggered: true,
          handoffReason: 'Customer requested human escalation',
          latencyMs: 190,
        }),
      },
    });
    const svc = new AiAgentService(prisma, inboxGateway, talknexBridge);

    await svc.handleInboundAutoReply({
      organizationId: 'org-1',
      conversationId: 'conv-1',
      contactId: 'c-1',
      contactName: 'Rahul',
      contactPhone: '+919876543210',
      phoneNumberId: 'pn-1',
      inboundText: 'I have a billing complaint',
    });

    expect(prisma.conversation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'conv-1' },
        data: expect.objectContaining({ aiBotPaused: true }),
      })
    );
    expect(inboxGateway.broadcastBotHandoff).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ conversationId: 'conv-1' })
    );
  });

  it('respects 24h customer window and falls back safely when TalkNex bridge is disabled', async () => {
    const expiredMocks = createMocks({
      conversation: {
        customerWindowExpiresAt: new Date(Date.now() - 60_000),
      },
    });
    const svcExpired = new AiAgentService(
      expiredMocks.prisma,
      expiredMocks.inboxGateway,
      expiredMocks.talknexBridge
    );
    await svcExpired.handleInboundAutoReply({
      organizationId: 'org-1',
      conversationId: 'conv-1',
      contactId: 'c-1',
      contactPhone: '+919876543210',
      phoneNumberId: 'pn-1',
      inboundText: 'Hello',
    });
    expect(expiredMocks.talknexBridge.generateChatReplyViaTalkNex).not.toHaveBeenCalled();

    const fallbackMocks = createMocks({
      bridge: { generateChatReplyViaTalkNex: jest.fn().mockResolvedValue(null) },
    });
    const svcFallback = new AiAgentService(
      fallbackMocks.prisma,
      fallbackMocks.inboxGateway,
      fallbackMocks.talknexBridge
    );
    const res = await svcFallback.generateReply('org-1', {
      message: 'What are your support hours?',
    });
    expect(res.providerUsed).toBe('KNOWLEDGE_BASE_ENGINE');
    expect(res.reply).toContain('9 AM to 7 PM');
  });
});

