import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
  Optional,
} from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { InboxGateway } from '../inbox/inbox.gateway';
import { TalkNexBridgeService } from '../talknex-bridge/talknex-bridge.service';
import {
  UpdateAiAgentConfigDto,
  TestAiReplyDto,
  CreateKnowledgeSnippetDto,
  UpdateKnowledgeSnippetDto,
} from './dto/ai-agent.dto';
import {
  encryptSecret,
  decryptSecret,
  assertSafeExternalUrl,
  assertSafeExternalUrlResolved,
  signConvozaPayload,
  META_CONFIG,
  buildMetaMessagePayload,
} from '@convoza/configuration';
import {
  AiProviderMode,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@convoza/shared-types';

@Injectable()
export class AiAgentService {
  private readonly logger = new Logger(AiAgentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inboxGateway: InboxGateway,
    @Optional() private readonly talknexBridge?: TalkNexBridgeService
  ) {}

  async getConfig(organizationId: string) {
    const existing = await this.prisma.aiAgentConfig.findUnique({
      where: { organizationId },
    });

    let config = existing;
    if (!config) {
      const bridge = this.prisma.talkNexBridgeConfig?.findUnique
        ? await this.prisma.talkNexBridgeConfig
            .findUnique({
              where: { organizationId },
              select: { enabled: true },
            })
            .catch(() => null)
        : null;

      config = await this.prisma.aiAgentConfig.upsert({
        where: { organizationId },
        create: {
          organizationId,
          providerMode: AiProviderMode.TALKNEX_BRAIN,
          isEnabled: Boolean(bridge?.enabled),
        },
        update: {},
      });
    }

    return {
      id: config.id,
      organizationId: config.organizationId,
      isEnabled: config.isEnabled,
      providerMode: config.providerMode,
      endpointUrl: config.endpointUrl || '',
      hasApiKey: Boolean(config.encryptedApiKey),
      hasWebhookSecret: Boolean(config.encryptedWebhookSecret),
      modelName: config.modelName,
      systemPrompt: config.systemPrompt,
      temperature: config.temperature,
      handoffKeywords: config.handoffKeywords,
      handoffMessage: config.handoffMessage,
      replyIn24hWindowOnly: config.replyIn24hWindowOnly,
      transcribeVoiceNotes: config.transcribeVoiceNotes,
      totalRepliesCount: config.totalRepliesCount,
      updatedAt: config.updatedAt,
    };
  }

  async updateConfig(organizationId: string, dto: UpdateAiAgentConfigDto) {
    let validatedUrl: string | undefined;
    if (dto.endpointUrl !== undefined) {
      const trimmed = dto.endpointUrl.trim();
      if (trimmed) {
        try {
          validatedUrl = assertSafeExternalUrl(trimmed);
        } catch (err: any) {
          throw new BadRequestException(err.message);
        }
      } else {
        validatedUrl = '';
      }
    }

    const data: any = {
      ...(dto.isEnabled !== undefined && { isEnabled: dto.isEnabled }),
      ...(dto.providerMode && { providerMode: dto.providerMode }),
      ...(validatedUrl !== undefined && { endpointUrl: validatedUrl || null }),
      ...(dto.modelName && { modelName: dto.modelName.trim() }),
      ...(dto.systemPrompt !== undefined && { systemPrompt: dto.systemPrompt.trim() }),
      ...(dto.temperature !== undefined && { temperature: dto.temperature }),
      ...(dto.handoffKeywords && {
        handoffKeywords: dto.handoffKeywords.map((k) => String(k).trim()).filter(Boolean),
      }),
      ...(dto.handoffMessage !== undefined && { handoffMessage: dto.handoffMessage.trim() }),
      ...(dto.replyIn24hWindowOnly !== undefined && {
        replyIn24hWindowOnly: dto.replyIn24hWindowOnly,
      }),
      ...(dto.transcribeVoiceNotes !== undefined && {
        transcribeVoiceNotes: dto.transcribeVoiceNotes,
      }),
    };

    if (dto.apiKey !== undefined) {
      data.encryptedApiKey = dto.apiKey.trim() ? encryptSecret(dto.apiKey.trim()) : null;
    }
    if (dto.webhookSecret !== undefined) {
      data.encryptedWebhookSecret = dto.webhookSecret.trim()
        ? encryptSecret(dto.webhookSecret.trim())
        : null;
    }

    await this.prisma.aiAgentConfig.upsert({
      where: { organizationId },
      create: { organizationId, ...data },
      update: data,
    });

    return this.getConfig(organizationId);
  }

  async getKnowledgeSnippets(organizationId: string) {
    return this.prisma.knowledgeSnippet.findMany({
      where: { organizationId },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async createKnowledgeSnippet(organizationId: string, dto: CreateKnowledgeSnippetDto) {
    return this.prisma.knowledgeSnippet.create({
      data: {
        organizationId,
        title: dto.title.trim(),
        content: dto.content.trim(),
        category: dto.category?.trim() || 'FAQ',
        sourceUrl: dto.sourceUrl?.trim() || null,
      },
    });
  }

  async updateKnowledgeSnippet(
    organizationId: string,
    id: string,
    dto: UpdateKnowledgeSnippetDto
  ) {
    const existing = await this.prisma.knowledgeSnippet.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Knowledge snippet not found');
    }

    return this.prisma.knowledgeSnippet.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.content !== undefined && { content: dto.content.trim() }),
        ...(dto.category !== undefined && { category: dto.category.trim() }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async deleteKnowledgeSnippet(organizationId: string, id: string) {
    const existing = await this.prisma.knowledgeSnippet.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Knowledge snippet not found');
    }
    await this.prisma.knowledgeSnippet.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Retrieve top relevant tenant knowledge snippets using keyword scoring
   */
  private selectRelevantKnowledge(
    query: string,
    snippets: Array<{ title: string; content: string; category: string }>
  ) {
    if (snippets.length === 0) return [];
    const tokens = query
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);

    const scored = snippets.map((s) => {
      const hay = `${s.title} ${s.content} ${s.category}`.toLowerCase();
      let score = 1;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 3;
      }
      return { snippet: s, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 5).map((s) => s.snippet);
  }

  /**
   * Resolve effective LLM provider settings (Tenant BYOK vs Super Admin Platform Default)
   */
  private async resolveProviderConnection(config: any) {
    if (
      config.providerMode !== AiProviderMode.PLATFORM_DEFAULT &&
      config.providerMode !== AiProviderMode.TALKNEX_BRAIN &&
      config.endpointUrl
    ) {
      const safeUrl = assertSafeExternalUrl(config.endpointUrl);
      return {
        mode: config.providerMode as AiProviderMode,
        endpointUrl: safeUrl,
        apiKey: config.encryptedApiKey ? decryptSecret(config.encryptedApiKey) : '',
        webhookSecret: config.encryptedWebhookSecret
          ? decryptSecret(config.encryptedWebhookSecret)
          : '',
        modelName: config.modelName || 'convoza-llm-v1',
      };
    }

    const platformRows = await this.prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            'PLATFORM_LLM_PROVIDER_MODE',
            'PLATFORM_LLM_ENDPOINT_URL',
            'PLATFORM_LLM_MODEL',
            'PLATFORM_LLM_API_KEY',
            'PLATFORM_LLM_WEBHOOK_SECRET',
          ],
        },
      },
    });
    const pMap = new Map(platformRows.map((r) => [r.key, r.value]));
    const rawUrl = (
      pMap.get('PLATFORM_LLM_ENDPOINT_URL') ||
      process.env.PLATFORM_LLM_ENDPOINT_URL ||
      ''
    ).trim();

    const mode =
      (pMap.get('PLATFORM_LLM_PROVIDER_MODE') as AiProviderMode) ||
      AiProviderMode.OPENAI_COMPATIBLE;

    const rawApiKey = pMap.get('PLATFORM_LLM_API_KEY') || process.env.PLATFORM_LLM_API_KEY || '';
    const rawSecret =
      pMap.get('PLATFORM_LLM_WEBHOOK_SECRET') || process.env.PLATFORM_LLM_WEBHOOK_SECRET || '';

    return {
      mode,
      endpointUrl: rawUrl ? assertSafeExternalUrl(rawUrl) : '',
      apiKey: rawApiKey ? decryptSecret(rawApiKey) : '',
      webhookSecret: rawSecret ? decryptSecret(rawSecret) : '',
      modelName: pMap.get('PLATFORM_LLM_MODEL') || config.modelName || 'convoza-llm-v1',
    };
  }

  /**
   * Generate a reply using Dual-Mode LLM Adapter (OpenAI-Compatible or Custom Signed Webhook)
   * with intelligent Knowledge Base fallback when no external LLM URL is configured yet.
   */
  async generateReply(
    organizationId: string,
    input: {
      message: string;
      conversationId?: string;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
      contact?: { id?: string; name?: string | null; phone?: string };
    }
  ) {
    const startMs = Date.now();
    const [config, activeSnippets, org] = await Promise.all([
      this.prisma.aiAgentConfig.upsert({
        where: { organizationId },
        create: { organizationId },
        update: {},
      }),
      this.prisma.knowledgeSnippet.findMany({
        where: { organizationId, isActive: true },
        take: 30,
      }),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true },
      }),
    ]);

    const lowerMsg = input.message.trim().toLowerCase();
    const handoffMatched = (config.handoffKeywords || []).find(
      (kw) => kw && lowerMsg.includes(kw.toLowerCase())
    );

    if (handoffMatched) {
      return {
        reply:
          config.handoffMessage ||
          'Connecting you with a human specialist on our team right away.',
        matchedSnippets: [],
        providerUsed: 'HUMAN_HANDOFF_GUARD',
        handoffTriggered: true,
        handoffReason: `Keyword matched: "${handoffMatched}"`,
        latencyMs: Date.now() - startMs,
      };
    }

    // Mode 0: Unified TalkNex AI Brain (Single Source of Truth for Chat + Voice Knowledge & Live API Tools)
    if (config.providerMode === AiProviderMode.TALKNEX_BRAIN && this.talknexBridge) {
      try {
        const unified = await this.talknexBridge.generateChatReplyViaTalkNex(organizationId, {
          message: input.message,
          conversationId: input.conversationId,
          contactPhone: input.contact?.phone,
          contactName: input.contact?.name,
          history: input.history,
          handoffKeywords: config.handoffKeywords || [],
          handoffMessage: config.handoffMessage || undefined,
        });
        if (unified && unified.reply) {
          return {
            reply: unified.reply,
            matchedSnippets: unified.matchedSources,
            toolsExecuted: unified.toolsExecuted,
            languageDetected: unified.languageDetected,
            ragSource: unified.ragSource,
            providerUsed: `TALKNEX_BRAIN (${unified.agentName})`,
            handoffTriggered: unified.handoffTriggered,
            handoffReason: unified.handoffReason,
            latencyMs: Date.now() - startMs,
          };
        }
      } catch (err: any) {
        this.logger.warn(
          `TalkNex AI Brain fallback triggered for org ${organizationId}: ${err?.message || err}`
        );
      }
    }

    const matched = this.selectRelevantKnowledge(input.message, activeSnippets);
    const knowledgeBlock =
      matched.length > 0
        ? matched.map((m, idx) => `[${idx + 1}] ${m.title}: ${m.content}`).join('\n')
        : 'No custom knowledge base entries matched.';

    const conn = await this.resolveProviderConnection(config);

    // Mode 1: Custom Signed JSON Webhook (Emperor Smart Solutions Custom LLM Webhook Contract)
    if (conn.endpointUrl && conn.mode === AiProviderMode.CUSTOM_WEBHOOK) {
      const payloadObj = {
        event: 'convoza.ai.generate_reply',
        timestamp: new Date().toISOString(),
        organization: { id: organizationId, name: org?.name || 'Workspace' },
        contact: input.contact || null,
        systemPrompt: config.systemPrompt,
        temperature: config.temperature,
        message: input.message,
        conversationHistory: input.history || [],
        knowledgeSnippets: matched.map((m) => ({
          title: m.title,
          content: m.content,
          category: m.category,
        })),
      };
      const rawJson = JSON.stringify(payloadObj);
      const signature = conn.webhookSecret
        ? signConvozaPayload(rawJson, conn.webhookSecret)
        : '';

      const { url: safeWebhookUrl } = await assertSafeExternalUrlResolved(conn.endpointUrl);
      const res = await axios.post(safeWebhookUrl, rawJson, {
        headers: {
          'Content-Type': 'application/json',
          ...(conn.apiKey ? { Authorization: `Bearer ${conn.apiKey}` } : {}),
          ...(signature ? { 'X-Convoza-AI-Signature': signature } : {}),
        },
        timeout: 15000,
        maxRedirects: 0,
      });

      const replyText = String(
        res.data?.reply || res.data?.message || res.data?.output || res.data?.text || ''
      ).trim();

      if (!replyText) {
        throw new BadRequestException('Custom LLM webhook returned an empty reply');
      }

      return {
        reply: replyText,
        matchedSnippets: matched.map((m) => m.title),
        providerUsed: 'CUSTOM_WEBHOOK',
        handoffTriggered: Boolean(res.data?.handoff),
        latencyMs: Date.now() - startMs,
      };
    }

    // Mode 2: OpenAI-Compatible /v1/chat/completions Adapter
    if (conn.endpointUrl) {
      const rawCompletionsUrl = conn.endpointUrl.endsWith('/chat/completions')
        ? conn.endpointUrl
        : `${conn.endpointUrl.replace(/\/$/, '')}/chat/completions`;
      const { url } = await assertSafeExternalUrlResolved(rawCompletionsUrl);

      const messages = [
        {
          role: 'system',
          content: `${config.systemPrompt}\n\nBusiness Name: ${org?.name || 'Business'}\nVerified Knowledge Base:\n${knowledgeBlock}`,
        },
        ...(input.history || []).slice(-8),
        { role: 'user', content: input.message },
      ];

      const res = await axios.post(
        url,
        {
          model: conn.modelName,
          temperature: config.temperature,
          messages,
        },
        {
          headers: {
            'Content-Type': 'application/json',
            ...(conn.apiKey ? { Authorization: `Bearer ${conn.apiKey}` } : {}),
          },
          timeout: 15000,
          maxRedirects: 0,
        }
      );

      const replyText = String(
        res.data?.choices?.[0]?.message?.content || res.data?.reply || ''
      ).trim();

      if (!replyText) {
        throw new BadRequestException('OpenAI-compatible LLM endpoint returned no message content');
      }

      return {
        reply: replyText,
        matchedSnippets: matched.map((m) => m.title),
        providerUsed: `OPENAI_COMPATIBLE (${conn.modelName})`,
        handoffTriggered: false,
        latencyMs: Date.now() - startMs,
      };
    }

    // Mode 3: Knowledge-Base Assisted Smart Responder (when external LLM URL is not yet configured)
    const best = matched[0];
    const smartFallback = best
      ? `${best.content}\n\n_(Reply "human" anytime to chat directly with a ${org?.name || 'team'} specialist.)_`
      : `Thank you for messaging ${org?.name || 'us'}! We have received your query and a team member can assist shortly, or ask about our products, pricing, or order status.`;

    return {
      reply: smartFallback,
      matchedSnippets: matched.map((m) => m.title),
      providerUsed: 'KNOWLEDGE_BASE_ENGINE',
      handoffTriggered: false,
      latencyMs: Date.now() - startMs,
    };
  }

  async testReply(organizationId: string, dto: TestAiReplyDto) {
    return this.generateReply(organizationId, {
      message: dto.message,
      history: dto.history,
    });
  }

  /**
   * Invoked asynchronously by WebhooksService on inbound customer text within the 24h free window
   */
  async handleInboundAutoReply(params: {
    organizationId: string;
    conversationId: string;
    contactId: string;
    contactName?: string | null;
    contactPhone: string;
    phoneNumberId: string;
    inboundText: string;
  }) {
    if (!params.inboundText.trim()) return;

    const config = await this.prisma.aiAgentConfig.findUnique({
      where: { organizationId: params.organizationId },
    });
    if (!config || !config.isEnabled) return;

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: params.conversationId },
    });
    if (!conversation || conversation.aiBotPaused) return;

    const isWindowOpen =
      conversation.customerWindowExpiresAt &&
      new Date(conversation.customerWindowExpiresAt) > new Date();
    if (config.replyIn24hWindowOnly && !isWindowOpen) return;

    const recentMsgs = await this.prisma.message.findMany({
      where: { conversationId: params.conversationId },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { direction: true, body: true },
    });

    const history = [...recentMsgs]
      .reverse()
      .filter((m) => m.body)
      .map((m) => ({
        role: (m.direction === MessageDirection.INBOUND ? 'user' : 'assistant') as
          | 'user'
          | 'assistant',
        content: String(m.body),
      }));

    const generated = await this.generateReply(params.organizationId, {
      message: params.inboundText,
      conversationId: params.conversationId,
      history,
      contact: {
        id: params.contactId,
        name: params.contactName,
        phone: params.contactPhone,
      },
    });

    if (generated.handoffTriggered) {
      await this.prisma.conversation.update({
        where: { id: params.conversationId },
        data: {
          aiBotPaused: true,
          aiPausedReason: generated.handoffReason || 'Customer requested human handoff',
        },
      });
      this.inboxGateway.broadcastBotHandoff(params.organizationId, {
        conversationId: params.conversationId,
        reason: generated.handoffReason || 'Customer requested human handoff',
      });
    }

    const phoneRecord = await this.prisma.phoneNumber.findUnique({
      where: { phoneNumberId: params.phoneNumberId },
      include: { whatsappAccount: { include: { credentials: true } } },
    });

    const encryptedToken = phoneRecord?.whatsappAccount?.credentials?.encryptedToken;
    const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    const hasLiveToken =
      Boolean(decryptedToken) &&
      !decryptedToken.includes('placeholder') &&
      !decryptedToken.includes('MetaPermanentToken');

    let liveWamid: string | undefined;
    if (hasLiveToken) {
      const payload = buildMetaMessagePayload({
        recipientPhone: params.contactPhone,
        type: MessageType.TEXT,
        body: generated.reply,
      });
      const res = await axios.post(
        `${META_CONFIG.GRAPH_API_BASE}/${params.phoneNumberId}/messages`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${decryptedToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );
      liveWamid = res.data?.messages?.[0]?.id;
    }

    const saved = await this.prisma.message.create({
      data: {
        organizationId: params.organizationId,
        phoneNumberId: params.phoneNumberId,
        contactId: params.contactId,
        conversationId: params.conversationId,
        direction: MessageDirection.OUTBOUND,
        type: MessageType.TEXT,
        status: hasLiveToken ? MessageStatus.SENT : MessageStatus.QUEUED,
        wamid: liveWamid,
        sentAt: hasLiveToken ? new Date() : undefined,
        body: generated.reply,
        billingCategory: 'SERVICE',
        isBillable: false,
      },
    });

    await Promise.all([
      this.prisma.conversation.update({
        where: { id: params.conversationId },
        data: {
          lastMessageAt: new Date(),
          lastMessagePreview: generated.reply.slice(0, 140),
        },
      }),
      this.prisma.aiAgentConfig.update({
        where: { organizationId: params.organizationId },
        data: { totalRepliesCount: { increment: 1 } },
      }),
    ]);

    this.inboxGateway.broadcastNewMessage(params.organizationId, saved);
  }
}
