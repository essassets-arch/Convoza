import * as fs from 'fs';
import * as path from 'path';
import {
  formatAiEngineLabel,
  formatAutomationCondition,
  formatAutomationTriggerLabel,
  formatConsentSource,
  formatCustomFieldLabel,
  formatCustomFieldValue,
  getVisibleCustomFieldEntries,
} from '../../apps/dashboard/src/lib/ui-formatters';
import { getWebsiteUrl } from '../../apps/dashboard/src/lib/api';

const CONVOZA_DASHBOARD_SRC = path.resolve(__dirname, '../../apps/dashboard/src');
const TALKNEX_WEB_SRC = path.resolve(__dirname, '../../../Talknex/apps/web/src');

function readDashboardFile(relPath: string): string {
  return fs.readFileSync(path.join(CONVOZA_DASHBOARD_SRC, relPath), 'utf8');
}

function readTalkNexWebFile(relPath: string): string {
  return fs.readFileSync(path.join(TALKNEX_WEB_SRC, relPath), 'utf8');
}

describe('CONVOZA Dashboard UI Formatters (Milestone A)', () => {
  describe('formatAiEngineLabel', () => {
    it('maps internal AI engine identifiers to plain-English labels', () => {
      expect(formatAiEngineLabel('KNOWLEDGE_BASE_ENGINE')).toBe('CONVOZA Knowledge Responder');
      expect(formatAiEngineLabel('HUMAN_HANDOFF_GUARD')).toBe('Team Handoff Rule');
      expect(formatAiEngineLabel('CUSTOM_WEBHOOK')).toBe('Custom Business Connection');
      expect(formatAiEngineLabel('TALKNEX_BRAIN')).toBe('TalkNex AI Brain');
      expect(formatAiEngineLabel('TALKNEX_BRAIN (Riya)')).toBe('TalkNex AI Brain (Riya)');
      expect(formatAiEngineLabel('OPENAI_COMPATIBLE')).toBe('Custom AI Assistant');
      expect(formatAiEngineLabel('OPENAI_COMPATIBLE (gpt-4o-mini)')).toBe(
        'Custom AI Assistant (gpt-4o-mini)'
      );
    });

    it('handles empty/null and unknown engine strings gracefully', () => {
      expect(formatAiEngineLabel('')).toBe('CONVOZA Knowledge Responder');
      expect(formatAiEngineLabel(null)).toBe('CONVOZA Knowledge Responder');
      expect(formatAiEngineLabel(undefined)).toBe('CONVOZA Knowledge Responder');
      expect(formatAiEngineLabel('PARTNER_RESPONDER')).toBe('Partner Responder');
    });
  });

  describe('formatConsentSource', () => {
    it('maps consent sources to human-friendly labels', () => {
      expect(formatConsentSource('IMPORT')).toBe('Imported');
      expect(formatConsentSource('INBOUND_MESSAGE')).toBe('WhatsApp Chat');
      expect(formatConsentSource('WHATSAPP_CALL')).toBe('WhatsApp Call');
      expect(formatConsentSource('MANUAL')).toBe('Added Manually');
      expect(formatConsentSource('inbound_message')).toBe('WhatsApp Chat');
    });

    it('falls back to Title Case for unknown sources and empty string for nullish', () => {
      expect(formatConsentSource('WEBSITE_FORM')).toBe('Website Form');
      expect(formatConsentSource('')).toBe('');
      expect(formatConsentSource(null)).toBe('');
      expect(formatConsentSource(undefined)).toBe('');
    });
  });

  describe('formatCustomFieldLabel', () => {
    it('maps known CRM and call sync fields to clean labels', () => {
      expect(formatCustomFieldLabel('leadScore')).toBe('Lead Score');
      expect(formatCustomFieldLabel('lastCallAt')).toBe('Last Call');
      expect(formatCustomFieldLabel('lastCallSummary')).toBe('Last Call Summary');
      expect(formatCustomFieldLabel('lastCallNextStep')).toBe('Next Step');
      expect(formatCustomFieldLabel('leadTemperature')).toBe('Lead Status');
      expect(formatCustomFieldLabel('preferredLanguage')).toBe('Language');
      expect(formatCustomFieldLabel('decisionMaker')).toBe('Decision Maker');
      expect(formatCustomFieldLabel('company')).toBe('Company');
      expect(formatCustomFieldLabel('budget')).toBe('Budget');
      expect(formatCustomFieldLabel('requirement')).toBe('Requirement');
      expect(formatCustomFieldLabel('timeline')).toBe('Timeline');
    });

    it('formats unknown camelCase and underscore keys to Title Case', () => {
      expect(formatCustomFieldLabel('shippingPinCode')).toBe('Shipping Pin Code');
      expect(formatCustomFieldLabel('order_status_code')).toBe('Order Status Code');
      expect(formatCustomFieldLabel('city')).toBe('City');
      expect(formatCustomFieldLabel('')).toBe('');
    });
  });

  describe('formatCustomFieldValue', () => {
    it('formats ISO 8601 timestamps deterministically in Asia/Kolkata', () => {
      const formatted = formatCustomFieldValue(
        'lastCallAt',
        '2026-12-09T09:33:00.000Z',
        'Asia/Kolkata'
      );
      expect(formatted).toMatch(/^9 Dec 2026,?\s*3:03\s*pm$/i);
    });

    it('formats leadScore as /100 for numeric and numeric-string values', () => {
      expect(formatCustomFieldValue('leadScore', 85)).toBe('85/100');
      expect(formatCustomFieldValue('leadScore', '92')).toBe('92/100');
      expect(formatCustomFieldValue('leadScore', 0)).toBe('0/100');
    });

    it('maps preferredLanguage codes to human-readable language names', () => {
      expect(formatCustomFieldValue('preferredLanguage', 'hi')).toBe('Hindi');
      expect(formatCustomFieldValue('preferredLanguage', 'hi-IN')).toBe('Hindi');
      expect(formatCustomFieldValue('preferredLanguage', 'hinglish')).toBe('Hinglish');
      expect(formatCustomFieldValue('preferredLanguage', 'gu')).toBe('Gujarati');
      expect(formatCustomFieldValue('preferredLanguage', 'gu-IN')).toBe('Gujarati');
      expect(formatCustomFieldValue('preferredLanguage', 'en')).toBe('English');
      expect(formatCustomFieldValue('preferredLanguage', 'en-IN')).toBe('English');
    });

    it('truncates long strings to <= 72 chars with ellipsis and formats booleans/nullish', () => {
      const longSummary =
        'Customer asked about business website pricing, delivery timeline, WhatsApp API integration, and GST invoice breakdown.';
      const truncated = formatCustomFieldValue('lastCallSummary', longSummary);
      expect(truncated.endsWith('...')).toBe(true);
      expect(truncated.length).toBeLessThanOrEqual(72);

      expect(formatCustomFieldValue('decisionMaker', true)).toBe('Yes');
      expect(formatCustomFieldValue('decisionMaker', false)).toBe('No');
      expect(formatCustomFieldValue('budget', null)).toBe('');
      expect(formatCustomFieldValue('budget', undefined)).toBe('');
      expect(formatCustomFieldValue('budget', '   ')).toBe('');
    });
  });

  describe('getVisibleCustomFieldEntries', () => {
    it('filters out null, undefined, empty, and whitespace-only values BEFORE .slice(0, 3)', () => {
      const customFields = {
        budget: null,
        timeline: undefined,
        requirement: '',
        notes: '   \t\n ',
        leadScore: 88,
        lastCallAt: '2026-12-09T09:33:00.000Z',
        preferredLanguage: 'hi-IN',
        company: 'Emperor Smart Solutions',
      };

      const visible = getVisibleCustomFieldEntries(customFields);
      expect(visible.map(([k]) => k)).toEqual([
        'leadScore',
        'lastCallAt',
        'preferredLanguage',
        'company',
      ]);

      // Must leave 3 non-empty pills rather than wasting slots on blank/null values
      const topThree = visible.slice(0, 3);
      expect(topThree).toHaveLength(3);
      expect(topThree.map(([k]) => k)).toEqual(['leadScore', 'lastCallAt', 'preferredLanguage']);
    });

    it('retains falsy-but-meaningful values (0, false) and handles nullish objects', () => {
      expect(getVisibleCustomFieldEntries(null)).toEqual([]);
      expect(getVisibleCustomFieldEntries(undefined)).toEqual([]);
      expect(
        getVisibleCustomFieldEntries({ leadScore: 0, decisionMaker: false, empty: ' ' })
      ).toEqual([
        ['leadScore', 0],
        ['decisionMaker', false],
      ]);
    });
  });

  describe('automation label helpers', () => {
    it('formats automation triggers and conditions into plain English', () => {
      expect(formatAutomationTriggerLabel('KEYWORD_DETECTED')).toBe('Keyword Match');
      expect(formatAutomationTriggerLabel('INCOMING_MESSAGE')).toBe('Every Incoming Message');
      expect(formatAutomationTriggerLabel('NEW_CONTACT')).toBe('New Contact');
      expect(
        formatAutomationCondition({ field: 'body', operator: 'CONTAINS', value: 'PRICE' })
      ).toBe('Message contains "PRICE"');
    });
  });
});

describe('getWebsiteUrl() SSR & browser URL resolution', () => {
  const env = process.env as Record<string, string | undefined>;
  const origNodeEnv = env.NODE_ENV;
  const origPublicWebsiteUrl = env.NEXT_PUBLIC_WEBSITE_URL;
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const origWindow = (globalThis as any).window;

  afterEach(() => {
    env.NODE_ENV = origNodeEnv;
    if (origPublicWebsiteUrl === undefined) {
      delete env.NEXT_PUBLIC_WEBSITE_URL;
    } else {
      env.NEXT_PUBLIC_WEBSITE_URL = origPublicWebsiteUrl;
    }
    if (hadWindow) {
      (globalThis as any).window = origWindow;
    } else {
      delete (globalThis as any).window;
    }
  });

  it('returns empty string in production SSR and http://localhost:3000 in dev SSR', () => {
    delete (globalThis as any).window;
    delete env.NEXT_PUBLIC_WEBSITE_URL;

    env.NODE_ENV = 'production';
    expect(getWebsiteUrl()).toBe('');

    env.NODE_ENV = 'development';
    expect(getWebsiteUrl()).toBe('http://localhost:3000');
  });

  it('strips trailing slash when NEXT_PUBLIC_WEBSITE_URL is explicitly configured', () => {
    delete (globalThis as any).window;
    env.NODE_ENV = 'production';
    env.NEXT_PUBLIC_WEBSITE_URL = 'https://convoza.emperorsmartsolutions.com/';
    expect(getWebsiteUrl()).toBe('https://convoza.emperorsmartsolutions.com');
  });

  it('resolves port 3001/3002 to :3000 and keeps production origin in browser', () => {
    delete env.NEXT_PUBLIC_WEBSITE_URL;

    (globalThis as any).window = {
      location: {
        protocol: 'http:',
        hostname: 'localhost',
        port: '3001',
        origin: 'http://localhost:3001',
      },
    };
    expect(getWebsiteUrl()).toBe('http://localhost:3000');

    (globalThis as any).window = {
      location: {
        protocol: 'http:',
        hostname: '127.0.0.1',
        port: '3002',
        origin: 'http://127.0.0.1:3002',
      },
    };
    expect(getWebsiteUrl()).toBe('http://127.0.0.1:3000');

    (globalThis as any).window = {
      location: {
        protocol: 'https:',
        hostname: 'convoza.emperorsmartsolutions.com',
        port: '',
        origin: 'https://convoza.emperorsmartsolutions.com',
      },
    };
    expect(getWebsiteUrl()).toBe('https://convoza.emperorsmartsolutions.com');
  });
});

describe('CONVOZA Fixed UI Regression Checks (Milestone A)', () => {
  it('TalkNexLookupToolsCard disables Chrome autofill on non-login store/token inputs', () => {
    const src = readDashboardFile('components/TalkNexLookupToolsCard.tsx');
    expect(src).toMatch(/<form\s+onSubmit=\{handleCreate\}\s+autoComplete="off"/);
    expect(src).toContain('name="convoza_lookup_store_domain"');
    expect(src).toContain('name="convoza_lookup_display_name"');
    expect(src).toContain('name="convoza_lookup_tool_name"');
    expect(src).toContain('name="convoza_lookup_auth_secret"');
    expect(src).toContain('name="convoza_lookup_endpoint_url"');
    expect(src).toContain('autoComplete="new-password"');
  });

  it('TalkNexAgentStudioDrawer applies !mt-0 on fixed inset-0 overlay to avoid 28px space-y-7 offset', () => {
    const src = readDashboardFile('components/TalkNexAgentStudioDrawer.tsx');
    expect(src).toContain('className="fixed inset-0 !mt-0 z-50 flex justify-end');
  });

  it('legacy /dashboard/login forwards cleanly to single canonical /login via buildWebsiteLoginRedirectUrl()', () => {
    const src = readDashboardFile('app/dashboard/login/page.tsx');
    expect(src).toContain("useState('/login')");
    expect(src).toContain('buildWebsiteLoginRedirectUrl');
    expect(src).toContain('window.location.replace(destination)');
    expect(src).not.toContain('http://localhost:3000/register');
  });

  it('automations/page.tsx enforces autofill hygiene and removes technical jargon', () => {
    const src = readDashboardFile('app/dashboard/automations/page.tsx');
    expect(src).toMatch(/onSubmit=\{handleSaveAiConfig\}\s+autoComplete="off"/);
    expect(src).toMatch(/onSubmit=\{handleCreateConnector\}\s+autoComplete="off"/);
    expect(src).toContain('name="convoza_ai_endpoint_url"');
    expect(src).toContain('name="convoza_ai_api_key"');
    expect(src).toContain('name="convoza_ai_webhook_secret"');
    expect(src).toContain('name="convoza_connector_secret"');
    expect(src).toContain('autoComplete="new-password"');
    expect(src).toContain('formatAiEngineLabel(testResponse.providerUsed)');
    expect(src).toContain('AI WhatsApp Autopilot');

    const bannedJargon = [
      'Dual-Mode Custom LLM AI Autopilot',
      'Custom LLM API (OpenAI-compatible or Signed Webhook)',
      'Engine: {testResponse.providerUsed}',
      'HMAC Signing Secret',
      'Bearer API Key',
      'Model Identifier',
    ];
    for (const phrase of bannedJargon) {
      expect(src).not.toContain(phrase);
    }
  });

  it('promotes AI Chatbot to CORE sidebar and simplifies automations to TalkNex-first Tab #1 with unified Training Docs', () => {
    const sidebarSrc = readDashboardFile('components/Sidebar.tsx');
    expect(sidebarSrc).toContain("name: 'AI Chatbot'");
    expect(sidebarSrc).not.toContain("name: 'AI & Automations'");
    const coreIdx = sidebarSrc.indexOf("title: 'CORE'");
    const mgmtIdx = sidebarSrc.indexOf("title: 'MANAGEMENT'");
    const aiChatbotIdx = sidebarSrc.indexOf("name: 'AI Chatbot'");
    expect(aiChatbotIdx).toBeGreaterThan(coreIdx);
    expect(aiChatbotIdx).toBeLessThan(mgmtIdx);

    const autoSrc = readDashboardFile('app/dashboard/automations/page.tsx');
    expect(autoSrc).toContain("useState<StudioSectionTab>('ai-agent')");
    expect(autoSrc).toContain("('TALKNEX_BRAIN')");
    expect(autoSrc).toContain('Activate TalkNex AI (1-Click Setup)');
    expect(autoSrc).toContain('Business Training Docs');
    expect(autoSrc).toContain('Advanced Settings');
    expect(autoSrc).toContain('<TalkNexAgentStudioDrawer');
    expect(autoSrc).not.toContain('Knowledge Base (${snippets.length})');
  });

  it('contacts/page.tsx formats consent, custom fields, and removes E.164/raw jargon', () => {
    const src = readDashboardFile('app/dashboard/contacts/page.tsx');
    expect(src).toContain('Verified Phone Format');
    expect(src).toContain('getVisibleCustomFieldEntries(contact.customFields)');
    expect(src).toContain('formatConsentSource(contact.consentSource)');
    expect(src).toContain('formatCustomFieldLabel(k)');
    expect(src).toContain('formatCustomFieldValue(k, v)');

    const bannedJargon = [
      'E.164 Normalized',
      'E.164 normalization',
      'E.164 with Country Code',
      'CSV Raw Data',
    ];
    for (const phrase of bannedJargon) {
      expect(src).not.toContain(phrase);
    }
  });

  it('settings/page.tsx and calls/page.tsx disable Chrome autofill on non-login inputs', () => {
    const settingsSrc = readDashboardFile('app/dashboard/settings/page.tsx');
    expect(settingsSrc).toMatch(/onSubmit=\{handleSaveOrg\}\s+autoComplete="off"/);
    expect(settingsSrc).toContain('name="convoza_org_support_email"');
    expect(settingsSrc).toContain('name="convoza_meta_pixel_id"');
    expect(settingsSrc).toContain('name="convoza_meta_capi_token"');
    expect(settingsSrc).toContain('autoComplete="new-password"');

    const callsSrc = readDashboardFile('app/dashboard/calls/page.tsx');
    expect(callsSrc).toMatch(/id="sip-routing-form"\s+onSubmit=\{handleSaveRouting\}\s+autoComplete="off"/);
    expect(callsSrc).toContain('name="convoza_sip_uri"');
    expect(callsSrc).toContain('name="convoza_off_hours_voice_url"');
  });
});

if (fs.existsSync(TALKNEX_WEB_SRC)) {
  describe('TalkNex Fixed UI Regression Checks (Milestone B)', () => {
    it('integrations/page.tsx prevents autofill pollution and keeps Copy ID single-line on 375px', () => {
      const src = readTalkNexWebFile('app/app/integrations/page.tsx');
      expect(src).toMatch(/onSubmit=\{handleSaveConvozaBridge\}\s+autoComplete="off"/);
      expect(src).toMatch(/onSubmit=\{handleSaveWhatsApp\}\s+autoComplete="off"/);
      expect(src).toMatch(/onSubmit=\{handleCreateWebhook\}\s+autoComplete="off"/);
      expect(src).toContain('name="talknex_convoza_url"');
      expect(src).toContain('name="talknex_convoza_org_id"');
      expect(src).toContain('name="talknex_convoza_pairing_key"');
      expect(src).toContain('name="talknex_wa_waba_id"');
      expect(src).toContain('name="talknex_wa_access_token"');
      expect(src).toContain('name="talknex_wa_app_secret"');
      expect(src).toContain('name="talknex_wa_verify_token"');
      expect(src).toContain('name="talknex_webhook_url"');
      expect(src).toContain('name="talknex_webhook_secret"');
      expect(src).toContain('autoComplete="new-password"');
      expect(src).toContain('flex-wrap items-center justify-between sm:justify-end');
      expect(src).toContain('whitespace-nowrap shrink-0');
    });

    it('AgentToolsPanel.tsx disables autofill on store domain, token, and URL fields', () => {
      const src = readTalkNexWebFile('components/portal/AgentToolsPanel.tsx');
      expect(src).toMatch(/onSubmit=\{handleCreate\}\s+autoComplete="off"/);
      expect(src).toContain('name="talknex_tool_store_domain"');
      expect(src).toContain('name="talknex_tool_display_name"');
      expect(src).toContain('name="talknex_tool_name"');
      expect(src).toContain('name="talknex_tool_auth_secret"');
      expect(src).toContain('name="talknex_tool_endpoint_url"');
      expect(src).toContain('autoComplete="new-password"');
    });

    it('PortalLayout.tsx adds aria-label="New Agent" to mobile + New Agent link', () => {
      const src = readTalkNexWebFile('components/portal/PortalLayout.tsx');
      expect(src).toMatch(/href="\/app\/agents\/new"\s+aria-label="New Agent"/);
    });

    it('CookieConsentBanner.tsx blurs focused descendant and sets inert when hiding banner', () => {
      const src = readTalkNexWebFile('components/layout/CookieConsentBanner.tsx');
      expect(src).toContain('bannerRef.current?.contains(document.activeElement)');
      expect(src).toContain('document.activeElement.blur()');
      expect(src).toContain('inert={!visible ? true : undefined}');
    });
  });
}
