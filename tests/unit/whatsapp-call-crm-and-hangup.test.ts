import 'reflect-metadata';
import axios from 'axios';
import { encryptSecret } from '../../packages/configuration/src';
import { TalkNexBridgeService } from '../../apps/api/src/modules/talknex-bridge/talknex-bridge.service';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service';
import { CallStatus } from '../../packages/shared-types/src';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('WhatsApp Instant Hangup & Call CRM Intelligence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('handles inbound call.terminate_meta by immediately calling Meta terminate API and updating DB', async () => {
    const encryptedToken = encryptSecret('EAAG_live_meta_token_for_unit_test_12345');
    mockedAxios.post.mockResolvedValue({ data: { success: true } } as any);

    const mockPrisma: any = {
      whatsAppCall: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'call-uuid-1',
          organizationId: 'org-ess',
          phoneNumberId: '1410175982181803',
          conversationId: 'conv-1',
          metaCallId: 'wacid.HBgMOTE2MzU0MzUxMDgw',
          talknexSessionId: 'wa-convoza-abc123',
          agentName: 'Riya',
          status: CallStatus.IN_PROGRESS,
          answeredAt: new Date(Date.now() - 42_000),
          durationSeconds: 0,
          phoneNumber: {
            whatsappAccount: { credentials: { encryptedToken } },
          },
        }),
        update: jest.fn().mockImplementation(async ({ data }: any) => ({
          id: 'call-uuid-1',
          metaCallId: 'wacid.HBgMOTE2MzU0MzUxMDgw',
          conversationId: 'conv-1',
          talknexSessionId: 'wa-convoza-abc123',
          agentName: 'Riya',
          status: data.status,
          durationSeconds: data.durationSeconds,
        })),
      },
    };
    const mockGateway: any = { broadcastCallStatus: jest.fn() };
    const service = new TalkNexBridgeService(mockPrisma, {} as any, mockGateway);

    const res: any = await service.handleInboundTalkNexEvent(
      'org-ess',
      { enabled: true, autoSyncSummaries: true },
      {
        event: 'call.terminate_meta',
        sessionId: 'wa-convoza-abc123',
        reason: 'CALLER_REQUESTED_HANGUP',
      }
    );

    expect(res.terminated).toBe(true);
    expect(res.metaNotified).toBe(true);
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    expect(mockedAxios.post.mock.calls[0][0]).toContain('/1410175982181803/calls');
    expect(mockedAxios.post.mock.calls[0][1]).toEqual({
      messaging_product: 'whatsapp',
      call_id: 'wacid.HBgMOTE2MzU0MzUxMDgw',
      action: 'terminate',
    });
    expect(mockGateway.broadcastCallStatus).toHaveBeenCalledWith(
      'org-ess',
      expect.objectContaining({
        callId: 'call-uuid-1',
        status: CallStatus.COMPLETED,
      })
    );
  });

  it('skips Meta terminate call idempotently when the WhatsApp call is already ended', async () => {
    const mockPrisma: any = {
      whatsAppCall: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'call-uuid-2',
          organizationId: 'org-ess',
          metaCallId: 'wacid.alreadyEnded',
          status: CallStatus.COMPLETED,
        }),
        update: jest.fn(),
      },
    };
    const service = new TalkNexBridgeService(mockPrisma, {} as any, { broadcastCallStatus: jest.fn() } as any);

    const res: any = await service.handleInboundTalkNexEvent(
      'org-ess',
      { enabled: true },
      { event: 'call.terminate_meta', sessionId: 'wa-convoza-ended' }
    );

    expect(res.terminated).toBe(false);
    expect(res.alreadyEnded).toBe(true);
    expect(mockedAxios.post).not.toHaveBeenCalled();
    expect(mockPrisma.whatsAppCall.update).not.toHaveBeenCalled();
  });

  it('syncs call.completed via talknexSessionId, stores full transcript & client details, enriches placeholder Contact & tags without duplicating notes', async () => {
    const contactUpdates: any[] = [];
    const callUpdates: any[] = [];
    const noteCreates: any[] = [];

    const mockPrisma: any = {
      conversation: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'conv-karan',
          organizationId: 'org-ess',
          contactId: 'contact-1',
          contact: {
            id: 'contact-1',
            name: '+916354351080', // placeholder phone-as-name -> SHOULD be enriched!
            phone: '+916354351080',
            email: null,
            customFields: { source: 'WhatsApp' },
          },
        }),
      },
      whatsAppCall: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'wacall-99',
          organizationId: 'org-ess',
          conversationId: 'conv-karan',
          metaCallId: 'wacid.live123',
          talknexSessionId: 'wa-convoza-live99',
          durationSeconds: 185,
          transcriptSummary: 'Answered live on WhatsApp by Riya.',
          endedAt: new Date(),
        }),
        update: jest.fn().mockImplementation(async ({ data }: any) => {
          callUpdates.push(data);
          return {
            id: 'wacall-99',
            metaCallId: 'wacid.live123',
            conversationId: 'conv-karan',
            talknexSessionId: 'wa-convoza-live99',
            ...data,
          };
        }),
      },
      contact: {
        update: jest.fn().mockImplementation(async ({ data }: any) => {
          contactUpdates.push(data);
          return data;
        }),
      },
      tag: {
        upsert: jest.fn().mockResolvedValue({ id: 'tag-warm', name: 'WARM_LEAD' }),
        findMany: jest.fn().mockResolvedValue([{ id: 'tag-cold' }]),
      },
      contactTag: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        upsert: jest.fn().mockResolvedValue({}),
      },
      membership: {
        findFirst: jest.fn().mockResolvedValue({ userId: 'owner-1' }),
      },
      internalNote: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => {
          noteCreates.push(data);
          return { id: 'note-1', ...data };
        }),
      },
    };
    const mockGateway: any = {
      broadcastCallStatus: jest.fn(),
      broadcastConversationUpdate: jest.fn(),
    };
    const service = new TalkNexBridgeService(mockPrisma, {} as any, mockGateway);

    const res: any = await service.handleInboundTalkNexEvent(
      'org-ess',
      { enabled: true, autoSyncSummaries: true, defaultAgentName: 'Riya' },
      {
        event: 'call.completed',
        callRecordId: 'tn-rec-1',
        sessionId: 'wa-convoza-live99',
        conversationId: 'conv-karan',
        contactPhone: '+916354351080',
        agentName: 'Riya — ESS Consultant',
        status: 'COMPLETED',
        durationSeconds: 196,
        summary: 'Karan wants an e-commerce store for luxury watches with budget ₹60k-₹2L.',
        temperature: 'WARM',
        score: 68,
        nextAction: 'Send portfolio and proposal on WhatsApp.',
        extractedDetails: {
          customerName: 'Karan Patel',
          company: 'Chrono Luxe',
          email: 'karan@chronoluxe.in',
          budget: '₹60k-₹2L',
          need: 'Premium e-commerce website for watches',
          timeline: '1 month',
          languageDetected: 'hinglish',
        },
        transcriptTurns: [
          { turnIndex: 1, speaker: 'AGENT', text: 'Namaste! Emperor Smart Solutions se Riya bol rahi hoon.' },
          { turnIndex: 2, speaker: 'USER', text: 'Hi, main Karan bol raha hoon Chrono Luxe se.' },
        ],
      }
    );

    expect(res.synced).toBe(true);
    expect(res.callId).toBe('wacall-99');
    expect(res.contactEnriched).toBe(true);
    expect(res.appliedTag).toBe('WARM_LEAD');

    expect(callUpdates).toHaveLength(1);
    expect(callUpdates[0].transcriptSummary).toContain('luxury watches');
    expect(callUpdates[0].leadTemperature).toBe('WARM');
    expect(callUpdates[0].leadScore).toBe(68);
    expect(callUpdates[0].transcriptTurns).toEqual([
      expect.objectContaining({ turnIndex: 1, speaker: 'AI' }),
      expect.objectContaining({ turnIndex: 2, speaker: 'CALLER' }),
    ]);

    expect(contactUpdates).toHaveLength(1);
    expect(contactUpdates[0].name).toBe('Karan Patel');
    expect(contactUpdates[0].email).toBe('karan@chronoluxe.in');
    expect(contactUpdates[0].customFields).toEqual(
      expect.objectContaining({
        source: 'WhatsApp',
        company: 'Chrono Luxe',
        budget: '₹60k-₹2L',
        requirement: 'Premium e-commerce website for watches',
        leadTemperature: 'WARM',
        leadScore: 68,
      })
    );
    expect(mockPrisma.contactTag.deleteMany).toHaveBeenCalledWith({
      where: { contactId: 'contact-1', tagId: { in: ['tag-cold'] } },
    });
    expect(noteCreates).toHaveLength(1);
  });

  it('enforces phone masking and CSV formula-injection neutralization in CallsService export and detail', async () => {
    const mockPrisma: any = {
      whatsAppCall: {
        findMany: jest.fn().mockResolvedValue([
          {
            startedAt: new Date('2026-12-09T07:00:00.000Z'),
            direction: 'INBOUND',
            status: 'COMPLETED',
            durationSeconds: 120,
            agentName: 'Riya',
            leadTemperature: 'HOT',
            leadScore: 90,
            transcriptSummary: '=HYPERLINK("http://evil.com","Click")',
            nextAction: '@SUM(A1:A5)',
            extractedDetails: { company: '+EvilCorp', budget: '₹2L' },
            contact: { name: 'Karan', phone: '+916354351080', email: 'karan@example.com' },
            phoneNumber: { displayPhoneNumber: '+91 83067 67847' },
          },
        ]),
        findFirst: jest.fn().mockResolvedValue({
          id: 'call-1',
          organizationId: 'org-ess',
          metaCallId: 'wacid.1',
          sdpOffer: 'v=0 secret sdp',
          sdpAnswer: 'v=0 secret answer',
          transcriptTurns: [{ turnIndex: 1, speaker: 'CALLER', text: 'Hello' }],
          contact: {
            id: 'c-1',
            name: 'Karan',
            phone: '+916354351080',
            email: null,
            customFields: {},
            tags: [],
          },
          phoneNumber: { id: 'p-1', displayPhoneNumber: '+91 83067 67847', verifiedName: 'ESS' },
        }),
      },
    };
    const callsService = new CallsService(mockPrisma, { broadcastCallStatus: jest.fn() } as any);

    const csv = await callsService.exportCallsCsv('org-ess', {
      userRole: 'AGENT',
      maskAgentPhones: true,
    });
    expect(csv).toContain('+91 •••• ••1080');
    expect(csv).not.toContain('6354351080');
    expect(csv).toContain(`"'=HYPERLINK`);
    expect(csv).toContain(`'@SUM(A1:A5)`);
    expect(csv).toContain(`'+EvilCorp`);

    const detail: any = await callsService.getCallDetail('org-ess', 'call-1', {
      userRole: 'AGENT',
      maskAgentPhones: true,
    });
    expect(detail.contact.phone).toBe('+91 •••• ••1080');
    expect(detail.sdpOffer).toBeUndefined();
    expect(detail.turnCount).toBe(1);
  });

  it('relays terminate to BOTH Meta and TalkNex when agent clicks End Call on an active AI WhatsApp call', async () => {
    const encryptedToken = encryptSecret('EAAG_live_meta_token_for_unit_test_12345');
    mockedAxios.post.mockResolvedValue({ data: { success: true } } as any);

    const mockPrisma: any = {
      whatsAppCall: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'call-active-ai',
          organizationId: 'org-ess',
          phoneNumberId: '1410175982181803',
          conversationId: 'conv-1',
          metaCallId: 'wacid.liveAIcall',
          talknexSessionId: 'wa-convoza-session77',
          agentName: 'Riya',
          answeredAt: new Date(Date.now() - 15_000),
          phoneNumber: {
            whatsappAccount: { credentials: { encryptedToken } },
          },
        }),
        update: jest.fn().mockImplementation(async ({ data }: any) => ({
          id: 'call-active-ai',
          metaCallId: 'wacid.liveAIcall',
          conversationId: 'conv-1',
          talknexSessionId: 'wa-convoza-session77',
          agentName: 'Riya',
          ...data,
        })),
      },
    };
    const mockBridge: any = {
      relayWhatsAppCallTerminate: jest.fn().mockResolvedValue(undefined),
    };
    const callsService = new CallsService(
      mockPrisma,
      { broadcastCallStatus: jest.fn() } as any,
      mockBridge
    );

    await callsService.rejectOrHangupCall('org-ess', 'call-active-ai', 'terminate');

    expect(mockedAxios.post).toHaveBeenCalledWith(
      expect.stringContaining('/1410175982181803/calls'),
      expect.objectContaining({ call_id: 'wacid.liveAIcall', action: 'terminate' }),
      expect.any(Object)
    );
    expect(mockBridge.relayWhatsAppCallTerminate).toHaveBeenCalledWith(
      'org-ess',
      'wa-convoza-session77',
      'wacid.liveAIcall',
      'AGENT_TERMINATED'
    );
  });

  it('never downgrades an existing HOT_LEAD contact tag or higher score when a brief COLD call occurs later', async () => {
    const contactUpdates: any[] = [];
    const mockPrisma: any = {
      conversation: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'conv-hot',
          organizationId: 'org-ess',
          contactId: 'contact-hot',
          contact: {
            id: 'contact-hot',
            name: 'Karan',
            phone: '+916354351080',
            email: null,
            customFields: { leadTemperature: 'HOT', leadScore: 95, budget: '₹2L' },
          },
        }),
      },
      whatsAppCall: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'wacall-short',
          organizationId: 'org-ess',
          conversationId: 'conv-hot',
          metaCallId: 'wacid.short',
          talknexSessionId: 'wa-convoza-short',
          durationSeconds: 20,
          endedAt: new Date(),
        }),
        update: jest.fn().mockResolvedValue({
          id: 'wacall-short',
          metaCallId: 'wacid.short',
          conversationId: 'conv-hot',
          talknexSessionId: 'wa-convoza-short',
          status: 'COMPLETED',
          durationSeconds: 20,
        }),
      },
      contact: {
        update: jest.fn().mockImplementation(async ({ data }: any) => {
          contactUpdates.push(data);
          return data;
        }),
      },
      tag: {
        upsert: jest.fn().mockResolvedValue({ id: 'tag-hot', name: 'HOT_LEAD' }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      contactTag: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        upsert: jest.fn().mockResolvedValue({}),
      },
      membership: { findFirst: jest.fn().mockResolvedValue(null) },
      internalNote: { findFirst: jest.fn(), create: jest.fn() },
    };
    const service = new TalkNexBridgeService(
      mockPrisma,
      {} as any,
      { broadcastCallStatus: jest.fn(), broadcastConversationUpdate: jest.fn() } as any
    );

    const res: any = await service.handleInboundTalkNexEvent(
      'org-ess',
      { enabled: true, autoSyncSummaries: true },
      {
        event: 'call.completed',
        sessionId: 'wa-convoza-short',
        conversationId: 'conv-hot',
        contactPhone: '+916354351080',
        status: 'COMPLETED',
        durationSeconds: 20,
        summary: 'Quick test call.',
        temperature: 'COLD',
        score: 10,
        skipInternalNote: true,
      }
    );

    expect(res.appliedTag).toBe('HOT_LEAD');
    expect(contactUpdates[0].customFields.leadTemperature).toBe('HOT');
    expect(contactUpdates[0].customFields.leadScore).toBe(95);
  });
});
