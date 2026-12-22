import axios from 'axios';
import {
  validateMetaTemplateBody,
  validateTemplateComponents,
} from '../../packages/validation/src';
import { TemplatesService } from '../../apps/api/src/modules/templates/templates.service';
import { encryptSecret } from '../../packages/configuration/src';
import { TemplateCategory, TemplateStatus } from '../../packages/shared-types/src';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('Meta Template Variable & Boundary Validation', () => {
  it('rejects templates ending in a variable even with trailing punctuation (exact Meta rejection rule)', () => {
    const res = validateMetaTemplateBody(
      'Hello {{1}}, here is an update regarding {{2}}.',
      TemplateCategory.UTILITY
    );
    expect(res.isValid).toBe(false);
    expect(res.errors.some((e) => e.toLowerCase().includes('end of the template'))).toBe(true);
  });

  it('rejects templates starting with a variable for UTILITY/MARKETING', () => {
    const res = validateMetaTemplateBody(
      '{{1}}, your order has been shipped and is arriving tomorrow.',
      TemplateCategory.UTILITY
    );
    expect(res.isValid).toBe(false);
    expect(res.errors.some((e) => e.toLowerCase().includes('start of the template'))).toBe(true);
  });

  it('allows AUTHENTICATION OTP templates starting with {{1}}', () => {
    const res = validateMetaTemplateBody(
      '{{1}} is your verification code. For your security, do not share this code.',
      TemplateCategory.AUTHENTICATION
    );
    expect(res.isValid).toBe(true);
  });

  it('rejects non-sequential or adjacent variables and insufficient static text', () => {
    const gap = validateMetaTemplateBody(
      'Hello {{1}}, your order {{3}} has been confirmed today.',
      TemplateCategory.UTILITY
    );
    expect(gap.isValid).toBe(false);
    expect(gap.errors.some((e) => e.includes('missing {{2}}'))).toBe(true);

    const adjacent = validateMetaTemplateBody(
      'Hello {{1}} {{2}}, your shipment has been scheduled for delivery.',
      TemplateCategory.UTILITY
    );
    expect(adjacent.isValid).toBe(false);
    expect(adjacent.errors.some((e) => e.toLowerCase().includes('next to each other'))).toBe(true);
  });

  it('accepts valid Meta UTILITY & MARKETING bodies with proper surrounding text', () => {
    const res = validateTemplateComponents(
      [
        {
          type: 'BODY',
          text: 'Hi {{1}}, your delivery address has been successfully updated to {{2}}. Contact {{3}} for any inquiries.',
        },
      ],
      TemplateCategory.UTILITY
    );
    expect(res.isValid).toBe(true);
  });
});

describe('TemplatesService — Meta Pre-Approved Library Instant Approval & Serialization', () => {
  let service: TemplatesService;
  let prismaMock: any;
  let spamShieldMock: any;

  beforeEach(() => {
    jest.clearAllMocks();
    const encryptedToken = encryptSecret('EAAG_live_test_token_12345');

    prismaMock = {
      whatsAppAccount: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'waba-row-1',
          organizationId: 'org-1',
          wabaId: '2216406062592763',
          name: 'Ad Mafia',
          credentials: { encryptedToken },
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'waba-row-1',
            organizationId: 'org-1',
            wabaId: '2216406062592763',
            name: 'Ad Mafia',
            credentials: { encryptedToken },
          },
        ]),
      },
      template: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'tpl-created-1',
          ...data,
        })),
        update: jest.fn().mockImplementation(async ({ where, data }) => ({
          id: where.id,
          ...data,
        })),
        upsert: jest.fn().mockImplementation(async ({ create }) => ({
          id: 'tpl-synced-1',
          ...create,
        })),
      },
    };

    spamShieldMock = {
      assertCleanContent: jest.fn().mockResolvedValue(undefined),
    };

    service = new TemplatesService(prismaMock, spamShieldMock);
  });

  it('adopts official Meta Library templates using library_template_name (NEVER broken fallback body)', async () => {
    mockedAxios.post.mockResolvedValueOnce({
      data: { id: 'meta_tpl_999', status: 'APPROVED', category: 'UTILITY' },
    } as any);
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        id: 'meta_tpl_999',
        name: 'address_update_v1',
        status: 'APPROVED',
        category: 'UTILITY',
        language: 'en_US',
        components: [
          { type: 'HEADER', format: 'TEXT', text: 'Address update' },
          {
            type: 'BODY',
            text: 'Hi {{1}}, your delivery address has been successfully updated to {{2}}. Contact {{3}} for any inquiries.',
          },
        ],
      },
    } as any);

    const created = await service.createFromMetaLibrary('org-1', {
      libraryTemplateName: 'address_update',
      source: 'META_API',
      customName: 'address_update_v1',
      language: 'en_US',
      category: TemplateCategory.UTILITY,
      headerText: 'Address update',
      bodyText:
        'Hi {{1}}, your delivery address has been successfully updated to {{2}}. Contact {{3}} for any inquiries.',
      submitImmediately: true,
    });

    // Verify official Meta library_template_name payload was sent
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    const [postUrl, postPayload] = mockedAxios.post.mock.calls[0];
    expect(postUrl).toContain('/2216406062592763/message_templates');
    expect(postPayload).toEqual({
      name: 'address_update_v1',
      category: 'UTILITY',
      language: 'en_US',
      library_template_name: 'address_update',
    });

    // Verify real approved status & authentic components saved in DB (not broken fallback)
    expect(created.status).toBe(TemplateStatus.APPROVED);
    expect(created.metaTemplateId).toBe('meta_tpl_999');
    expect(JSON.stringify(created.components)).toContain('delivery address has been successfully updated');
    expect(JSON.stringify(created.components)).not.toContain('here is an update regarding');
  });

  it('forwards library_template_button_inputs for official Meta Library URL buttons', async () => {
    mockedAxios.post.mockResolvedValueOnce({
      data: { id: 'meta_tpl_1000', status: 'APPROVED', category: 'UTILITY' },
    } as any);
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        id: 'meta_tpl_1000',
        status: 'APPROVED',
        components: [
          { type: 'HEADER', format: 'TEXT', text: 'Your appointment was canceled' },
          {
            type: 'BODY',
            text: 'Hello {{1}}, your upcoming appointment with {{2}} on {{3}} at {{4}} has been canceled. Let us know if you need to reschedule.',
          },
          {
            type: 'BUTTONS',
            buttons: [{ type: 'URL', text: 'View details', url: 'https://waignite.com' }],
          },
        ],
      },
    } as any);

    await service.createFromMetaLibrary('org-1', {
      libraryTemplateName: 'appointment_cancellation_1',
      source: 'META_API',
      customName: 'appointment_cancellation_1_v2',
      language: 'en_US',
      category: TemplateCategory.UTILITY,
      buttonInputs: [{ type: 'URL', url: 'https://waignite.com', text: 'View details' }],
      submitImmediately: true,
    });

    const [, postPayload] = mockedAxios.post.mock.calls[0];
    expect(postPayload).toEqual({
      name: 'appointment_cancellation_1_v2',
      category: 'UTILITY',
      language: 'en_US',
      library_template_name: 'appointment_cancellation_1',
      library_template_button_inputs: [
        {
          type: 'URL',
          url: { base_url: 'https://waignite.com' },
        },
      ],
    });
  });

  it('preserves COPY_CODE LTO buttons without mangling them into QUICK_REPLY', () => {
    const built = (service as any).buildMetaSubmissionComponents(TemplateCategory.MARKETING, [
      { type: 'HEADER', format: 'IMAGE' },
      {
        type: 'LIMITED_TIME_OFFER',
        limited_time_offer: { text: 'Flash Offer!', has_expiration: true },
      },
      {
        type: 'BODY',
        text: 'Hello {{1}}, grab flat 25% off on our new launch today before the timer ends!',
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'COPY_CODE', example: 'FESTIVE25' },
          { type: 'URL', text: 'Shop Offer', url: 'https://waignite.com' },
        ],
      },
    ]);

    const btnComp = built.find((c: any) => c.type === 'BUTTONS');
    expect(btnComp.buttons).toEqual([
      { type: 'COPY_CODE', example: 'FESTIVE25' },
      { type: 'URL', text: 'Shop Offer', url: 'https://waignite.com' },
    ]);
  });

  it('follows Meta cursor pagination in syncTemplates()', async () => {
    mockedAxios.get
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              id: 'm1',
              name: 'tpl_page_1',
              language: 'en_US',
              category: 'UTILITY',
              status: 'APPROVED',
              components: [{ type: 'BODY', text: 'Page 1 approved template text.' }],
            },
          ],
          paging: { next: 'https://graph.facebook.com/v20.0/2216406062592763/message_templates?after=abc' },
        },
      } as any)
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              id: 'm2',
              name: 'tpl_page_2',
              language: 'en_US',
              category: 'UTILITY',
              status: 'APPROVED',
              components: [{ type: 'BODY', text: 'Page 2 approved template text.' }],
            },
          ],
        },
      } as any);

    const res = await service.syncTemplates('org-1');
    expect(res.syncedCount).toBe(2);
    expect(mockedAxios.get).toHaveBeenCalledTimes(2);
  });
});
