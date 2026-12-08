import * as crypto from 'crypto';
import * as dns from 'dns';
import * as net from 'net';

export const APP_CONFIG = {
  NAME: 'CONVOZA',
  TAGLINE: 'Conversations. Connected.',
  DEFAULT_PORT: 4000,
  API_PREFIX: '/api/v1',
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
  CUSTOMER_SERVICE_WINDOW_HOURS: 24,
  CUSTOMER_SERVICE_WINDOW_MS: 24 * 60 * 60 * 1000,
  E164_PHONE_REGEX: /^\+[1-9]\d{1,14}$/,
};

export const META_CONFIG = {
  GRAPH_API_VERSION: process.env.META_GRAPH_API_VERSION || 'v20.0',
  GRAPH_API_BASE: `https://graph.facebook.com/${process.env.META_GRAPH_API_VERSION || 'v20.0'}`,
  OAUTH_ACCESS_TOKEN_URL: `https://graph.facebook.com/${process.env.META_GRAPH_API_VERSION || 'v20.0'}/oauth/access_token`,
  WEBHOOK_VERIFY_TOKEN: process.env.META_WEBHOOK_VERIFY_TOKEN || 'convoza_meta_verify_token_secure_2026',
  APP_SECRET: process.env.META_APP_SECRET || 'convoza_meta_app_secret_placeholder',
  APP_ID: process.env.META_APP_ID || '4558736907726599',
  CONFIG_ID: process.env.META_CONFIG_ID || '',
  HOSTED_ES_URL: process.env.META_HOSTED_ES_URL || '',
  SYSTEM_USER_ACCESS_TOKEN: process.env.META_SYSTEM_USER_ACCESS_TOKEN || '',
};

export const WORKER_CONFIG = {
  POLL_INTERVAL_MS: 1500,
  BATCH_SIZE: 50,
  MAX_RETRY_ATTEMPTS: 5,
  BASE_BACKOFF_MS: 2000,
  MAX_BACKOFF_MS: 60000,
  LOCK_TIMEOUT_SECONDS: 120,
};

// ==========================================
// Security, Masking, SSRF & Cryptographic Utilities
// ==========================================

const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const LEGACY_DEFAULT_KEY = crypto.scryptSync(
  process.env.CREDENTIALS_ENCRYPTION_KEY || 'convoza-super-secret-master-key-32b',
  'salt',
  32
);

function getRawMasterSecret(keyId: 'curr' | 'prev' = 'curr'): string {
  if (keyId === 'prev' && process.env.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS) {
    return process.env.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS;
  }
  return process.env.CREDENTIALS_ENCRYPTION_KEY || 'convoza-super-secret-master-key-32b';
}

function deriveEnvelopeKey(masterSecret: string, salt: Buffer): Buffer {
  return Buffer.from(
    crypto.hkdfSync('sha256', Buffer.from(masterSecret, 'utf8'), salt, Buffer.from('convoza-aes-256-gcm-v1'), 32)
  );
}

/**
 * Encrypt sensitive credentials (Meta access tokens, TOTP secrets, LLM API keys, CAPI tokens)
 * using versioned AES-256-GCM envelopes (`v1:k1:<salt>:<iv>:<tag>:<ciphertext>`) with per-record HKDF salt.
 */
export function encryptSecret(plainText: string, customKey?: Buffer): string {
  if (!plainText) return '';
  if (customKey) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, customKey, iv);
    let encrypted = cipher.update(plainText, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    return `${iv.toString('hex')}:${authTag}:${encrypted}`;
  }

  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const keyId = process.env.CREDENTIALS_ENCRYPTION_KEY_ID || 'k1';
  const key = deriveEnvelopeKey(getRawMasterSecret('curr'), salt);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, iv);

  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return `v1:${keyId}:${salt.toString('hex')}:${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypt sensitive credentials using versioned AES-256-GCM (supports key rotation + legacy 3-part format)
 */
export function decryptSecret(cipherText: string, customKey?: Buffer): string {
  if (!cipherText || !cipherText.includes(':')) return cipherText;
  try {
    const parts = cipherText.split(':');

    // Versioned v1 envelope: v1:<keyId>:<saltHex>:<ivHex>:<authTagHex>:<encryptedHex>
    if (parts[0] === 'v1' && parts.length === 6) {
      const [, , saltHex, ivHex, authTagHex, encryptedHex] = parts;
      const salt = Buffer.from(saltHex, 'hex');
      const iv = Buffer.from(ivHex, 'hex');
      const authTag = Buffer.from(authTagHex, 'hex');

      const candidateSecrets = [getRawMasterSecret('curr')];
      if (process.env.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS) {
        candidateSecrets.push(process.env.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS);
      }

      for (const secret of candidateSecrets) {
        try {
          const key = customKey || deriveEnvelopeKey(secret, salt);
          const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
          decipher.setAuthTag(authTag);
          let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
          decrypted += decipher.final('utf8');
          return decrypted;
        } catch {
          // Try previous rotation secret if present
        }
      }
      return '';
    }

    // Legacy 3-part envelope (`<ivHex>:<authTagHex>:<encryptedHex>`) — preserves live production WABA tokens
    if (parts.length !== 3) return cipherText;

    const [ivHex, authTagHex, encryptedHex] = parts;
    const candidateLegacyKeys: Buffer[] = customKey
      ? [customKey]
      : [
          crypto.scryptSync(getRawMasterSecret('curr'), 'salt', 32),
          ...(process.env.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS
            ? [crypto.scryptSync(process.env.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS, 'salt', 32)]
            : []),
          LEGACY_DEFAULT_KEY,
        ];

    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');

    for (const key of candidateLegacyKeys) {
      try {
        const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
        decipher.setAuthTag(authTag);
        let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
      } catch {
        // Try next candidate key
      }
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Sign outbound CONVOZA webhook / Custom LLM payload with HMAC-SHA256
 */
export function signConvozaPayload(rawBody: string | Buffer, secret: string): string {
  if (!secret) return '';
  return 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

/**
 * Server-side phone masking for AGENT / VIEWER privacy protection.
 * Example: +919876541080 -> +91 •••• ••1080
 */
export function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return '';
  const trimmed = String(phone).trim();
  if (trimmed.length <= 6) return '••••••';
  const prefix = trimmed.startsWith('+') ? trimmed.slice(0, 3) : trimmed.slice(0, 2);
  const last4 = trimmed.slice(-4);
  return `${prefix} •••• ••${last4}`;
}

/**
 * Determine if the given workspace role must receive masked customer phone numbers
 */
export function shouldMaskPhoneForRole(role?: string | null, maskEnabled?: boolean): boolean {
  if (!maskEnabled) return false;
  const normalized = String(role || '').toUpperCase();
  return normalized === 'AGENT' || normalized === 'VIEWER';
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (net.isIPv6(clean)) {
    if (clean === '::1' || clean === '::') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // Unique local
    if (clean.startsWith('fe80')) return true; // Link-local
    if (clean.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(clean.slice(7));
    }
    return false;
  }
  return false;
}

/**
 * SSRF Guard for user-supplied outbound URLs (Custom LLM, Voice-AI Webhook, Outbound Webhooks).
 * Rejects loopback, private RFC1918 ranges, cloud metadata IPs, internal hostnames, and non-HTTP(S) schemes.
 */
export function assertSafeExternalUrl(
  rawUrl: string,
  options?: { allowHttp?: boolean }
): string {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('Endpoint URL is required');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format');
  }

  const allowHttp = options?.allowHttp === true;
  if (parsed.protocol !== 'https:' && !(allowHttp && parsed.protocol === 'http:')) {
    throw new Error('External endpoint URL must use HTTPS');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'host.docker.internal'
  ) {
    throw new Error('Private or local hostnames are blocked for security (SSRF protection)');
  }

  if (net.isIP(host.replace(/^\[|\]$/g, '')) && isPrivateOrReservedIp(host)) {
    throw new Error('Private, loopback, or cloud-metadata IP addresses are blocked (SSRF protection)');
  }

  return parsed.toString();
}

/**
 * DNS-Rebinding-Proof Async SSRF Guard.
 * Validates URL syntax/scheme AND resolves all DNS A/AAAA records to guarantee zero resolution to
 * loopback, RFC1918 private networks, link-local, CGNAT, or cloud metadata (169.254.169.254).
 */
export async function assertSafeExternalUrlResolved(
  rawUrl: string,
  options?: { allowHttp?: boolean; lookupFn?: typeof dns.promises.lookup }
): Promise<{ url: string; resolvedIps: string[] }> {
  const safeUrl = assertSafeExternalUrl(rawUrl, options);
  const parsed = new URL(safeUrl);
  const bareHost = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();

  if (net.isIP(bareHost)) {
    if (isPrivateOrReservedIp(bareHost)) {
      throw new Error('Resolved IP address is private or reserved (SSRF blocked)');
    }
    return { url: safeUrl, resolvedIps: [bareHost] };
  }

  const lookup = options?.lookupFn || dns.promises.lookup;
  let records: Array<{ address: string; family: number }>;
  try {
    records = (await lookup(bareHost, { all: true })) as Array<{ address: string; family: number }>;
  } catch {
    throw new Error(`Unable to resolve external hostname: ${bareHost}`);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(`External hostname resolved to zero IP addresses: ${bareHost}`);
  }

  const resolvedIps: string[] = [];
  for (const rec of records) {
    if (!rec?.address || isPrivateOrReservedIp(rec.address)) {
      throw new Error(
        `Hostname ${bareHost} resolved to a blocked private/internal IP (${rec?.address || 'invalid'}) — DNS-rebinding SSRF blocked`
      );
    }
    resolvedIps.push(rec.address);
  }

  return { url: safeUrl, resolvedIps };
}

// ==========================================
// RFC 6238 TOTP 2FA, Recovery Codes & One-Time Token Hashing
// ==========================================

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(encoded: string): Buffer {
  const cleaned = encoded.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

export function buildTotpOtpAuthUri(options: {
  secret: string;
  accountEmail: string;
  issuer?: string;
}): string {
  const issuer = options.issuer || 'CONVOZA';
  const label = encodeURIComponent(`${issuer}:${options.accountEmail}`);
  const params = new URLSearchParams({
    secret: options.secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function generateTotpCode(secretBase32: string, timestampMs = Date.now(), stepSeconds = 30): string {
  const step = Math.floor(timestampMs / 1000 / stepSeconds);
  return generateHotpStep(secretBase32, step);
}

function generateHotpStep(secretBase32: string, step: number): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  let tmp = step;
  for (let i = 7; i >= 0; i--) {
    counterBuf[i] = tmp & 0xff;
    tmp = Math.floor(tmp / 256);
  }
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

/**
 * Verifies a 6-digit RFC 6238 TOTP code within ±windowSteps (default ±1 = ±30s)
 * and returns the exact matched timeStep so Redis can enforce single-use replay rejection.
 */
export function verifyTotpCode(
  secretBase32: string,
  code: string,
  timestampMs = Date.now(),
  windowSteps = 1
): { valid: boolean; matchedStep?: number } {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized) || !secretBase32) {
    return { valid: false };
  }
  const currentStep = Math.floor(timestampMs / 1000 / 30);
  for (let offset = -windowSteps; offset <= windowSteps; offset++) {
    const step = currentStep + offset;
    const expected = generateHotpStep(secretBase32, step);
    if (
      crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(normalized, 'utf8'))
    ) {
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false };
}

export function hashOneTimeToken(raw: string): string {
  return crypto.createHash('sha256').update(String(raw).trim().toUpperCase()).digest('hex');
}

export function generateRecoveryCodes(count = 8): { plainCodes: string[]; hashedCodes: string[] } {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let partA = '';
    let partB = '';
    for (let j = 0; j < 4; j++) partA += alphabet[bytes[j] % alphabet.length];
    for (let j = 4; j < 8; j++) partB += alphabet[bytes[j] % alphabet.length];
    const code = `${partA}-${partB}`;
    plainCodes.push(code);
    hashedCodes.push(hashOneTimeToken(code));
  }
  return { plainCodes, hashedCodes };
}

// ==========================================
// Frictionless Cryptographic Proof-of-Work (Bot Shield Fallback)
// ==========================================

export interface PowChallenge {
  challengeId: string;
  prefix: string;
  difficulty: number;
  expiresAtMs: number;
  signature: string;
}

export function createPowChallenge(options: {
  action: string;
  clientIp: string;
  secret: string;
  difficulty?: number;
  ttlMs?: number;
}): PowChallenge {
  const challengeId = crypto.randomBytes(16).toString('hex');
  const difficulty = options.difficulty ?? 3;
  const expiresAtMs = Date.now() + (options.ttlMs ?? 5 * 60 * 1000);
  const prefix = `${challengeId}:${options.action}:${difficulty}:${expiresAtMs}`;
  const signature = crypto
    .createHmac('sha256', options.secret)
    .update(`${prefix}:${options.clientIp}`)
    .digest('hex');

  return { challengeId, prefix, difficulty, expiresAtMs, signature };
}

export function solvePowChallenge(prefix: string, difficulty: number): string {
  const target = '0'.repeat(Math.max(1, difficulty));
  let nonce = 0;
  while (nonce < 10_000_000) {
    const candidate = String(nonce);
    const digest = crypto.createHash('sha256').update(`${prefix}:${candidate}`).digest('hex');
    if (digest.startsWith(target)) {
      return candidate;
    }
    nonce++;
  }
  throw new Error('Unable to solve PoW challenge within iteration bound');
}

export function verifyPowSolution(options: {
  challengeId: string;
  action: string;
  difficulty: number;
  expiresAtMs: number;
  signature: string;
  nonce: string;
  clientIp: string;
  secret: string;
}): boolean {
  if (!options.challengeId || !options.signature || !options.nonce) return false;
  if (Date.now() > Number(options.expiresAtMs)) return false;
  if (options.difficulty < 2 || options.difficulty > 6) return false;

  const prefix = `${options.challengeId}:${options.action}:${options.difficulty}:${options.expiresAtMs}`;
  const expectedSig = crypto
    .createHmac('sha256', options.secret)
    .update(`${prefix}:${options.clientIp}`)
    .digest('hex');

  try {
    if (
      !crypto.timingSafeEqual(
        Buffer.from(expectedSig, 'utf8'),
        Buffer.from(String(options.signature), 'utf8')
      )
    ) {
      return false;
    }
  } catch {
    return false;
  }

  const target = '0'.repeat(options.difficulty);
  const digest = crypto.createHash('sha256').update(`${prefix}:${options.nonce}`).digest('hex');
  return digest.startsWith(target);
}

/**
 * Verify Meta Webhook X-Hub-Signature-256
 */
export function verifyMetaWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader?: string,
  appSecret?: string
): boolean {
  if (!signatureHeader) return false;
  const secret = appSecret || META_CONFIG.APP_SECRET;
  const hmac = crypto.createHmac('sha256', secret);
  const digest = 'sha256=' + hmac.update(rawBody).digest('hex');

  try {
    return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signatureHeader));
  } catch {
    return false;
  }
}

/**
 * Verify Razorpay Webhook Signature
 */
export function verifyRazorpaySignature(
  rawBody: string,
  signature: string,
  webhookSecret: string
): boolean {
  if (!signature || !webhookSecret) return false;
  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(signature));
  } catch {
    return false;
  }
}

/**
 * Verify Shopify X-Shopify-Hmac-Sha256 (Base64)
 */
export function verifyShopifySignature(
  rawBody: string | Buffer,
  hmacHeader?: string,
  secret?: string
): boolean {
  if (!hmacHeader || !secret) return false;
  const digest = crypto.createHmac('sha256', secret).update(rawBody).digest('base64');
  try {
    return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(hmacHeader));
  } catch {
    return false;
  }
}

/**
 * Build an official Meta WhatsApp Cloud API v20.0 /messages payload.
 * Handles TEXT, media, UTILITY/MARKETING/AUTH templates, CAROUSEL/LTO templates,
 * and INTERACTIVE messages (Reply Buttons, List Menus, Location Request, Flows, Call Permission Request).
 */
export function buildMetaMessagePayload(options: {
  recipientPhone: string;
  type: string;
  body?: string;
  mediaUrl?: string;
  templateName?: string;
  templateLanguage?: string;
  templateCategory?: string;
  templateComponents?: any[];
  templateParameters?: Record<string, any> | null;
  interactive?: {
    kind:
      | 'REPLY_BUTTONS'
      | 'LIST_MENU'
      | 'LOCATION_REQUEST'
      | 'FLOW'
      | 'CALL_PERMISSION_REQUEST';
    headerText?: string;
    bodyText: string;
    footerText?: string;
    buttons?: Array<{ id: string; title: string }>;
    listButtonText?: string;
    sections?: Array<{
      title: string;
      rows: Array<{ id: string; title: string; description?: string }>;
    }>;
    flowId?: string;
    flowCta?: string;
    flowToken?: string;
    flowScreen?: string;
  };
}): Record<string, any> {
  const to = options.recipientPhone.replace(/[^\d]/g, '');
  const base: Record<string, any> = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
  };

  // Interactive Messages (Buttons, List, Location Request, Flow, Call Permission)
  if ((options.type || '').toUpperCase() === 'INTERACTIVE' && options.interactive) {
    const ic = options.interactive;
    base.type = 'interactive';

    if (ic.kind === 'CALL_PERMISSION_REQUEST') {
      base.interactive = {
        type: 'call_permission_request',
        body: {
          text:
            ic.bodyText ||
            'May our team call you on WhatsApp to assist with your inquiry?',
        },
        action: { name: 'call_permission_request' },
      };
      return base;
    }

    if (ic.kind === 'LOCATION_REQUEST') {
      base.interactive = {
        type: 'location_request_message',
        body: { text: ic.bodyText || 'Please share your delivery location pin.' },
        action: { name: 'send_location' },
      };
      return base;
    }

    if (ic.kind === 'FLOW' && ic.flowId) {
      base.interactive = {
        type: 'flow',
        ...(ic.headerText ? { header: { type: 'text', text: ic.headerText } } : {}),
        body: { text: ic.bodyText },
        ...(ic.footerText ? { footer: { text: ic.footerText } } : {}),
        action: {
          name: 'flow',
          parameters: {
            flow_message_version: '3',
            flow_token: ic.flowToken || `cvz_flow_${Date.now()}`,
            flow_id: ic.flowId,
            flow_cta: (ic.flowCta || 'Open Form').slice(0, 20),
            flow_action: 'navigate',
            ...(ic.flowScreen
              ? { flow_action_payload: { screen: ic.flowScreen } }
              : {}),
          },
        },
      };
      return base;
    }

    if (ic.kind === 'LIST_MENU' && Array.isArray(ic.sections) && ic.sections.length > 0) {
      base.interactive = {
        type: 'list',
        ...(ic.headerText ? { header: { type: 'text', text: ic.headerText } } : {}),
        body: { text: ic.bodyText },
        ...(ic.footerText ? { footer: { text: ic.footerText } } : {}),
        action: {
          button: (ic.listButtonText || 'View Options').slice(0, 20),
          sections: ic.sections.map((s) => ({
            title: s.title.slice(0, 24),
            rows: s.rows.slice(0, 10).map((r) => ({
              id: r.id,
              title: r.title.slice(0, 24),
              ...(r.description ? { description: r.description.slice(0, 72) } : {}),
            })),
          })),
        },
      };
      return base;
    }

    // Default Interactive: Reply Buttons (up to 3)
    const btns = (ic.buttons || []).slice(0, 3);
    base.interactive = {
      type: 'button',
      ...(ic.headerText ? { header: { type: 'text', text: ic.headerText } } : {}),
      body: { text: ic.bodyText },
      ...(ic.footerText ? { footer: { text: ic.footerText } } : {}),
      action: {
        buttons: btns.map((b, i) => ({
          type: 'reply',
          reply: {
            id: b.id || `btn_${i + 1}`,
            title: b.title.slice(0, 20),
          },
        })),
      },
    };
    return base;
  }

  if (options.type === 'TEMPLATE' && options.templateName) {
    const paramsMap = options.templateParameters || {};
    const orderedValues = Object.keys(paramsMap)
      .filter((k) => /^\d+$/.test(k))
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => String(paramsMap[k]));

    const sendComponents: any[] = [];
    const tplComponents = Array.isArray(options.templateComponents) ? options.templateComponents : [];
    const isAuth = (options.templateCategory || '').toUpperCase() === 'AUTHENTICATION';

    // 1. Header component parameters
    const headerDef = tplComponents.find((c) => (c.type || '').toUpperCase() === 'HEADER');
    if (headerDef && !isAuth) {
      const format = (headerDef.format || 'TEXT').toUpperCase();
      if (format === 'TEXT' && typeof headerDef.text === 'string' && headerDef.text.includes('{{')) {
        const headerVal = paramsMap['header_1'] || orderedValues[0] || 'Customer';
        sendComponents.push({
          type: 'header',
          parameters: [{ type: 'text', text: String(headerVal) }],
        });
      } else if (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(format) && options.mediaUrl) {
        const mediaKey = format.toLowerCase();
        sendComponents.push({
          type: 'header',
          parameters: [{ type: mediaKey, [mediaKey]: { link: options.mediaUrl } }],
        });
      }
    }

    // 1b. Limited Time Offer expiration parameter
    const ltoDef = tplComponents.find(
      (c) => (c.type || '').toUpperCase() === 'LIMITED_TIME_OFFER'
    );
    if (ltoDef) {
      const expMs =
        Number(paramsMap['lto_expiration_ms']) || Date.now() + 48 * 3600 * 1000;
      sendComponents.push({
        type: 'limited_time_offer',
        parameters: [
          {
            type: 'limited_time_offer',
            limited_time_offer: { expiration_time_ms: expMs },
          },
        ],
      });
    }

    // 2. Body component parameters
    const bodyDef = tplComponents.find((c) => (c.type || '').toUpperCase() === 'BODY');
    const bodyVarMatches =
      typeof bodyDef?.text === 'string' ? bodyDef.text.match(/\{\{(\d+)\}\}/g) : null;
    const expectedBodyVarCount = isAuth
      ? Math.max(1, bodyVarMatches ? new Set(bodyVarMatches).size : 1)
      : bodyVarMatches
        ? new Set(bodyVarMatches).size
        : orderedValues.length;

    if (expectedBodyVarCount > 0 && orderedValues.length > 0) {
      const bodyParams = [];
      for (let i = 0; i < expectedBodyVarCount; i++) {
        const val = paramsMap[String(i + 1)] ?? orderedValues[i] ?? orderedValues[0] ?? '';
        bodyParams.push({ type: 'text', text: String(val) });
      }
      sendComponents.push({
        type: 'body',
        parameters: bodyParams,
      });
    }

    // 3. Button parameters (OTP, Copy Coupon Code, Dynamic URL)
    const buttonsDef = tplComponents.find((c) => (c.type || '').toUpperCase() === 'BUTTONS');
    const buttonsList: any[] = Array.isArray(buttonsDef?.buttons) ? buttonsDef.buttons : [];

    if (buttonsList.length > 0) {
      buttonsList.forEach((btn, idx) => {
        const btnType = (btn.type || '').toUpperCase();
        const hasDynamicUrl =
          btnType === 'URL' && typeof btn.url === 'string' && btn.url.includes('{{');
        const isOtpBtn =
          btnType === 'OTP' || (isAuth && idx === 0 && (btnType === 'URL' || btnType === 'OTP'));
        const isCopyCode = btnType === 'COPY_CODE';

        if (isCopyCode) {
          const coupon = paramsMap[`coupon_${idx}`] || paramsMap['coupon'] || 'OFFER20';
          sendComponents.push({
            type: 'button',
            sub_type: 'copy_code',
            index: String(idx),
            parameters: [{ type: 'coupon_code', coupon_code: String(coupon).slice(0, 15) }],
          });
        } else if (isOtpBtn || hasDynamicUrl) {
          const btnVal = paramsMap[`button_${idx}`] || paramsMap['1'] || orderedValues[0] || '';
          if (btnVal) {
            sendComponents.push({
              type: 'button',
              sub_type: 'url',
              index: String(idx),
              parameters: [{ type: 'text', text: String(btnVal) }],
            });
          }
        }
      });
    } else if (isAuth && orderedValues.length > 0) {
      sendComponents.push({
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [{ type: 'text', text: String(orderedValues[0]) }],
      });
    }

    // 4. Carousel cards parameters (if template contains CAROUSEL component)
    const carouselDef = tplComponents.find((c) => (c.type || '').toUpperCase() === 'CAROUSEL');
    if (carouselDef && Array.isArray(carouselDef.cards) && Array.isArray(paramsMap['cards'])) {
      sendComponents.push({
        type: 'carousel',
        cards: paramsMap['cards'],
      });
    }

    base.type = 'template';
    base.template = {
      name: options.templateName,
      language: { code: options.templateLanguage || 'en_US' },
      ...(sendComponents.length > 0 ? { components: sendComponents } : {}),
    };
    return base;
  }

  if (
    ['IMAGE', 'VIDEO', 'DOCUMENT', 'AUDIO'].includes((options.type || '').toUpperCase()) &&
    options.mediaUrl
  ) {
    const mediaKey = options.type.toLowerCase();
    base.type = mediaKey;
    base[mediaKey] = {
      link: options.mediaUrl,
      ...(options.body && mediaKey !== 'audio' ? { caption: options.body } : {}),
    };
    return base;
  }

  base.type = 'text';
  base.text = { preview_url: false, body: options.body || '' };
  return base;
}
