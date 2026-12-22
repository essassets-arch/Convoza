import { APP_CONFIG } from '@convoza/configuration';
import {
  TemplateCategory,
  TemplateComponentType,
  ConsentStatus,
  UserRole,
  OnboardingType,
} from '@convoza/shared-types';

export interface ValidationResult<T = unknown> {
  isValid: boolean;
  errors: string[];
  data?: T;
}

/**
 * Normalize phone number into E.164 standard.
 * e.g., "919876543210" -> "+919876543210", "+1 (555) 234-5678" -> "+15552345678"
 */
export function normalizeE164(phone: string): { isValid: boolean; normalized: string; error?: string } {
  if (!phone) {
    return { isValid: false, normalized: '', error: 'Phone number is required' };
  }
  let clean = phone.replace(/[^\d+]/g, '');
  if (!clean.startsWith('+')) {
    clean = '+' + clean;
  }
  
  if (!APP_CONFIG.E164_PHONE_REGEX.test(clean)) {
    return {
      isValid: false,
      normalized: clean,
      error: 'Invalid E.164 phone format. Must start with + followed by country code and 7-14 digits.',
    };
  }
  return { isValid: true, normalized: clean };
}

/**
 * Validate Template Name: only lowercase alphanumeric and underscores allowed by Meta.
 */
export function validateTemplateName(name: string): ValidationResult<string> {
  const errors: string[] = [];
  if (!name || name.trim().length === 0) {
    errors.push('Template name is required');
  } else {
    const trimmed = name.trim();
    if (!/^[a-z0-9_]{1,512}$/.test(trimmed)) {
      errors.push('Template name can only contain lowercase letters, numbers, and underscores (max 512 characters).');
    }
    return { isValid: errors.length === 0, errors, data: trimmed };
  }
  return { isValid: false, errors };
}

/**
 * Validate Meta WhatsApp template BODY text against official Cloud API rules:
 * - Non-AUTHENTICATION templates cannot start or end with a {{n}} variable (ignoring boundary punctuation)
 * - Placeholders must be numbered sequentially starting at {{1}} without gaps
 * - Placeholders cannot be directly adjacent without separating text
 * - Must contain sufficient surrounding static text relative to placeholder count
 */
export function validateMetaTemplateBody(
  bodyText: string,
  category?: string
): ValidationResult<string> {
  const errors: string[] = [];
  const trimmed = (bodyText || '').trim();
  if (!trimmed) {
    errors.push('Template body text is required.');
    return { isValid: false, errors };
  }

  const normalizedCategory = String(category || '').toUpperCase();
  if (normalizedCategory === TemplateCategory.AUTHENTICATION) {
    return { isValid: true, errors: [], data: trimmed };
  }

  // Meta strips leading/trailing whitespace & punctuation before checking variable boundaries
  const boundaryStripped = trimmed
    .replace(/^[\s.,!?;:\-–—"'()[\]]+/, '')
    .replace(/[\s.,!?;:\-–—"'()[\]]+$/, '');

  if (/^\{\{\d+\}\}/.test(boundaryStripped)) {
    errors.push(
      "Variables can't be at the start of the template. Add introductory text before {{1}}."
    );
  }
  if (/\{\{\d+\}\}$/.test(boundaryStripped)) {
    errors.push(
      "Variables can't be at the end of the template. Add closing words after the last variable."
    );
  }

  if (/\{\{\d+\}\}\s*\{\{\d+\}\}/.test(trimmed)) {
    errors.push(
      'Variables cannot be placed right next to each other. Add words between placeholders.'
    );
  }

  const rawMatches = trimmed.match(/\{\{(\d+)\}\}/g) || [];
  if (rawMatches.length > 0) {
    const uniqueNums = Array.from(
      new Set(rawMatches.map((m) => Number(m.replace(/\D/g, ''))))
    ).sort((a, b) => a - b);

    if (uniqueNums[0] !== 1) {
      errors.push('Template variables must start at {{1}}.');
    } else {
      for (let i = 0; i < uniqueNums.length; i++) {
        if (uniqueNums[i] !== i + 1) {
          errors.push(
            `Template variables must be numbered sequentially starting at {{1}} (missing {{${i + 1}}}).`
          );
          break;
        }
      }
    }

    const staticWords = trimmed
      .replace(/\{\{\d+\}\}/g, ' ')
      .replace(/[^\p{L}\p{N}\s₹$€£%]/gu, ' ')
      .split(/\s+/)
      .filter(Boolean);

    if (staticWords.length < uniqueNums.length * 2) {
      errors.push(
        'Add more words around your variables — Meta requires sufficient static text relative to placeholders.'
      );
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: trimmed,
  };
}

/**
 * Validate template components (Body required, Meta variable rules, header/footer limits)
 */
export function validateTemplateComponents(
  components: any[],
  category?: string
): ValidationResult<any[]> {
  const errors: string[] = [];
  if (!Array.isArray(components) || components.length === 0) {
    errors.push('Template must contain at least a BODY component');
    return { isValid: false, errors };
  }

  const bodyComp = components.find(
    (c) => String(c?.type || '').toUpperCase() === TemplateComponentType.BODY
  );
  const hasBody =
    Boolean(bodyComp) &&
    ((typeof bodyComp.text === 'string' && bodyComp.text.trim().length > 0) ||
      bodyComp.add_security_recommendation !== undefined);
  if (!hasBody) {
    errors.push('Template must have a non-empty BODY component');
  } else if (typeof bodyComp.text === 'string' && bodyComp.text.trim().length > 0) {
    const bodyCheck = validateMetaTemplateBody(bodyComp.text, category);
    if (!bodyCheck.isValid) {
      errors.push(...bodyCheck.errors);
    }
  }

  const headerComponents = components.filter(
    (c) => String(c?.type || '').toUpperCase() === TemplateComponentType.HEADER
  );
  if (headerComponents.length > 1) {
    errors.push('Template cannot have more than 1 HEADER component');
  }

  const footerComponents = components.filter(
    (c) => String(c?.type || '').toUpperCase() === TemplateComponentType.FOOTER
  );
  if (footerComponents.length > 1) {
    errors.push('Template cannot have more than 1 FOOTER component');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: components,
  };
}

/**
 * Extract variable tokens `{{1}}`, `{{2}}` from text
 */
export function extractTemplateVariables(text?: string): string[] {
  if (!text) return [];
  const matches = text.match(/\{\{(\d+)\}\}/g);
  if (!matches) return [];
  return Array.from(new Set(matches));
}

/**
 * Validate Contact Input
 */
export function validateContactInput(input: {
  phone: string;
  name?: string;
  email?: string;
  consentStatus?: ConsentStatus;
}): ValidationResult<{ phone: string; name?: string; email?: string; consentStatus: ConsentStatus }> {
  const errors: string[] = [];
  const phoneCheck = normalizeE164(input.phone);
  if (!phoneCheck.isValid) {
    errors.push(phoneCheck.error || 'Invalid phone number');
  }

  if (input.email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(input.email)) {
      errors.push('Invalid email address format');
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      phone: phoneCheck.normalized,
      name: input.name?.trim(),
      email: input.email?.trim().toLowerCase(),
      consentStatus: input.consentStatus || ConsentStatus.OPTED_IN,
    },
  };
}

