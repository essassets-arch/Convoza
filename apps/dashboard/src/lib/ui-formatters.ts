const CUSTOM_FIELD_LABELS: Record<string, string> = {
  leadScore: 'Lead Score',
  lastCallAt: 'Last Call',
  lastCallSummary: 'Last Call Summary',
  lastCallNextStep: 'Next Step',
  leadTemperature: 'Lead Status',
  preferredLanguage: 'Language',
  decisionMaker: 'Decision Maker',
  company: 'Company',
  budget: 'Budget',
  requirement: 'Requirement',
  timeline: 'Timeline',
};

const CONSENT_SOURCE_LABELS: Record<string, string> = {
  IMPORT: 'Imported',
  INBOUND_MESSAGE: 'WhatsApp Chat',
  WHATSAPP_CALL: 'WhatsApp Call',
  MANUAL: 'Added Manually',
};

const LANGUAGE_LABELS: Record<string, string> = {
  hi: 'Hindi',
  'hi-in': 'Hindi',
  hinglish: 'Hinglish',
  gu: 'Gujarati',
  'gu-in': 'Gujarati',
  en: 'English',
  'en-in': 'English',
  'en-us': 'English',
  'en-gb': 'English',
};

const TRIGGER_LABELS: Record<string, string> = {
  KEYWORD_DETECTED: 'Keyword Match',
  INCOMING_MESSAGE: 'Every Incoming Message',
  NEW_CONTACT: 'New Contact',
};

function toTitleCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatAiEngineLabel(providerUsed?: string | null): string {
  const raw = String(providerUsed || '').trim();
  if (!raw) return 'CONVOZA Knowledge Responder';
  if (raw === 'KNOWLEDGE_BASE_ENGINE') return 'CONVOZA Knowledge Responder';
  if (raw === 'HUMAN_HANDOFF_GUARD') return 'Team Handoff Rule';
  if (raw === 'CUSTOM_WEBHOOK') return 'Custom Business Connection';

  const talknexMatch = raw.match(/^TALKNEX_BRAIN(?:\s*\((.+)\))?$/);
  if (talknexMatch) {
    return talknexMatch[1] ? `TalkNex AI Brain (${talknexMatch[1]})` : 'TalkNex AI Brain';
  }

  const openAiMatch = raw.match(/^OPENAI_COMPATIBLE(?:\s*\((.+)\))?$/);
  if (openAiMatch) {
    return openAiMatch[1] ? `Custom AI Assistant (${openAiMatch[1]})` : 'Custom AI Assistant';
  }

  return toTitleCase(raw);
}

export function formatConsentSource(source?: string | null): string {
  const raw = String(source || '').trim();
  if (!raw) return '';
  return CONSENT_SOURCE_LABELS[raw.toUpperCase()] || toTitleCase(raw);
}

export function formatCustomFieldLabel(key: string): string {
  const trimmed = String(key || '').trim();
  if (!trimmed) return '';
  if (CUSTOM_FIELD_LABELS[trimmed]) {
    return CUSTOM_FIELD_LABELS[trimmed];
  }
  return trimmed
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatCustomFieldValue(
  key: string,
  value: unknown,
  timeZone?: string
): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';

  if (key === 'leadScore') {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return `${value}/100`;
    }
    if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim())) {
      return `${value.trim()}/100`;
    }
  }

  if (key === 'preferredLanguage' && typeof value === 'string') {
    const mapped = LANGUAGE_LABELS[value.trim().toLowerCase()];
    if (mapped) return mapped;
  }

  const trimmed = String(value).trim();
  if (!trimmed) return '';

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        ...(timeZone ? { timeZone } : {}),
      }).format(parsed);
    }
  }

  if (trimmed.length > 72) {
    return `${trimmed.slice(0, 69).trimEnd()}...`;
  }

  return trimmed;
}

export function getVisibleCustomFieldEntries(
  customFields?: Record<string, unknown> | null
): Array<[string, unknown]> {
  if (!customFields || typeof customFields !== 'object') return [];
  return Object.entries(customFields).filter(
    ([, val]) => val !== null && val !== undefined && String(val).trim() !== ''
  );
}

export function formatAutomationTriggerLabel(trigger: string): string {
  const raw = String(trigger || '').trim();
  if (!raw) return '';
  return TRIGGER_LABELS[raw] || toTitleCase(raw);
}

export function formatAutomationCondition(condition: {
  field: string;
  operator: string;
  value: string;
}): string {
  const fieldLabel =
    condition.field === 'body' ? 'Message' : formatCustomFieldLabel(condition.field);
  const opMap: Record<string, string> = {
    CONTAINS: 'contains',
    EQUALS: 'equals',
    STARTS_WITH: 'starts with',
  };
  const opLabel =
    opMap[condition.operator] || condition.operator.toLowerCase().replace(/_/g, ' ');
  return `${fieldLabel} ${opLabel} "${condition.value}"`;
}
