// ==========================================
// CONVOZA - Shared TypeScript Definitions
// ==========================================

export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ORG_OWNER = 'ORG_OWNER',
  ORG_ADMIN = 'ORG_ADMIN',
  MANAGER = 'MANAGER',
  AGENT = 'AGENT',
  VIEWER = 'VIEWER'
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  phone?: string;
  avatarUrl?: string;
  isSuperAdmin: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMembership {
  id: string;
  organizationId: string;
  userId: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string;
  isSuspended: boolean;
  suspensionReason?: string;
  settings?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------
// WhatsApp Account & Meta Integration
// ------------------------------------------

export enum WhatsAppAccountStatus {
  CONNECTED = 'CONNECTED',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  DISCONNECTED = 'DISCONNECTED',
  RESTRICTED = 'RESTRICTED'
}

export enum QualityRating {
  GREEN = 'GREEN',
  YELLOW = 'YELLOW',
  RED = 'RED',
  UNKNOWN = 'UNKNOWN'
}

export enum MessagingTier {
  TIER_50 = 'TIER_50',
  TIER_250 = 'TIER_250',
  TIER_1K = 'TIER_1K',
  TIER_10K = 'TIER_10K',
  TIER_100K = 'TIER_100K',
  TIER_UNLIMITED = 'TIER_UNLIMITED'
}

export enum OnboardingType {
  EMBEDDED_SIGNUP = 'EMBEDDED_SIGNUP',
  MANUAL = 'MANUAL'
}

export interface WhatsAppAccount {
  id: string;
  organizationId: string;
  wabaId: string;
  name: string;
  onboardingType: OnboardingType;
  status: WhatsAppAccountStatus;
  webhookSubscribed: boolean;
  createdAt: string;
  updatedAt: string;
  phoneNumbers?: WhatsAppPhoneNumber[];
}

export interface WhatsAppPhoneNumber {
  id: string;
  whatsappAccountId: string;
  organizationId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  verifiedName: string;
  qualityRating: QualityRating;
  messagingLimitTier: MessagingTier;
  codeVerificationStatus: string;
  isDefault: boolean;
  lastSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------
// WhatsApp Templates
// ------------------------------------------

export enum TemplateCategory {
  MARKETING = 'MARKETING',
  UTILITY = 'UTILITY',
  AUTHENTICATION = 'AUTHENTICATION'
}

export enum TemplateStatus {
  DRAFT = 'DRAFT',
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  PAUSED = 'PAUSED',
  DISABLED = 'DISABLED'
}

export enum TemplateComponentType {
  HEADER = 'HEADER',
  BODY = 'BODY',
  FOOTER = 'FOOTER',
  BUTTONS = 'BUTTONS',
  CAROUSEL = 'CAROUSEL',
  LIMITED_TIME_OFFER = 'LIMITED_TIME_OFFER'
}

export enum HeaderFormat {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
  DOCUMENT = 'DOCUMENT'
}

export enum ButtonType {
  QUICK_REPLY = 'QUICK_REPLY',
  URL = 'URL',
  PHONE_NUMBER = 'PHONE_NUMBER',
  OTP = 'OTP'
}

export interface TemplateButton {
  type: ButtonType;
  text: string;
  url?: string;
  phoneNumber?: string;
  example?: string[];
}

export interface TemplateComponent {
  type: TemplateComponentType;
  format?: HeaderFormat;
  text?: string;
  example?: {
    header_text?: string[];
    body_text?: string[][];
    header_handle?: string[];
  };
  buttons?: TemplateButton[];
}

export interface WhatsAppTemplate {
  id: string;
  organizationId: string;
  whatsappAccountId: string;
  name: string;
  language: string;
  category: TemplateCategory;
  status: TemplateStatus;
  metaTemplateId?: string;
  rejectionReason?: string;
  components: TemplateComponent[];
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------
// Contacts & Audience
// ------------------------------------------

export enum ConsentStatus {
  OPTED_IN = 'OPTED_IN',
  OPTED_OUT = 'OPTED_OUT',
  PENDING = 'PENDING'
}

export enum ConsentSource {
  IMPORT = 'IMPORT',
  WEBSITE_FORM = 'WEBSITE_FORM',
  WHATSAPP_INBOUND = 'WHATSAPP_INBOUND',
  API = 'API',
  CHECKOUT = 'CHECKOUT'
}

export interface Contact {
  id: string;
  organizationId: string;
  phone: string;
  name?: string;
  email?: string;
  customFields?: Record<string, unknown>;
  consentStatus: ConsentStatus;
  consentSource?: ConsentSource;
  consentTimestamp?: string;
  tags?: Tag[];
  createdAt: string;
  updatedAt: string;
}

export interface Tag {
  id: string;
  organizationId: string;
  name: string;
  color?: string;
}

export interface ContactList {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  contactCount: number;
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------
// Messaging & 24h Customer Service Window
// ------------------------------------------

export enum MessageDirection {
  INBOUND = 'INBOUND',
  OUTBOUND = 'OUTBOUND'
}

export enum MessageType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
  DOCUMENT = 'DOCUMENT',
  AUDIO = 'AUDIO',
  TEMPLATE = 'TEMPLATE',
  INTERACTIVE = 'INTERACTIVE'
}

export enum MessageStatus {
  QUEUED = 'QUEUED',
  SENDING = 'SENDING',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  READ = 'READ',
  FAILED = 'FAILED'
}

export interface Message {
  id: string;
  organizationId: string;
  phoneNumberId: string;
  contactId: string;
  conversationId: string;
  direction: MessageDirection;
  type: MessageType;
  status: MessageStatus;
  wamid?: string;
  body?: string;
  mediaUrl?: string;
  mediaType?: string;
  templateId?: string;
  templateParameters?: Record<string, unknown>;
  errorMessage?: string;
  errorCode?: string;
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  createdAt: string;
}

// ------------------------------------------
// Shared Inbox & Conversations
// ------------------------------------------

export enum ConversationStatus {
  OPEN = 'OPEN',
  RESOLVED = 'RESOLVED',
  SNOOZED = 'SNOOZED'
}

export interface Conversation {
  id: string;
  organizationId: string;
  phoneNumberId: string;
  contactId: string;
  contact?: Contact;
  status: ConversationStatus;
  assignedToUserId?: string;
  assignedUser?: UserProfile;
  unreadCount: number;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  customerWindowExpiresAt?: string;
  isWindowActive?: boolean;
  notes?: InternalNote[];
  createdAt: string;
  updatedAt: string;
}

export interface InternalNote {
  id: string;
  conversationId: string;
  userId: string;
  user?: UserProfile;
  content: string;
  createdAt: string;
}

// ------------------------------------------
// Campaigns
// ------------------------------------------

export enum CampaignStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  PROCESSING = 'PROCESSING',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED'
}

export enum CampaignRecipientStatus {
  QUEUED = 'QUEUED',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  READ = 'READ',
  FAILED = 'FAILED',
  EXCLUDED_NO_CONSENT = 'EXCLUDED_NO_CONSENT',
  EXCLUDED_OPT_OUT = 'EXCLUDED_OPT_OUT'
}

export interface Campaign {
  id: string;
  organizationId: string;
  phoneNumberId: string;
  templateId: string;
  name: string;
  status: CampaignStatus;
  scheduledAt?: string;
  startedAt?: string;
  completedAt?: string;
  totalRecipients: number;
  queuedCount: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  repliedCount: number;
  variableMapping?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------
// Automations
// ------------------------------------------

export enum AutomationTrigger {
  INCOMING_MESSAGE = 'INCOMING_MESSAGE',
  KEYWORD_DETECTED = 'KEYWORD_DETECTED',
  NEW_CONTACT = 'NEW_CONTACT',
  CAMPAIGN_REPLY = 'CAMPAIGN_REPLY',
  CONVERSATION_ASSIGNED = 'CONVERSATION_ASSIGNED'
}

export enum AutomationActionType {
  SEND_TEMPLATE = 'SEND_TEMPLATE',
  SEND_TEXT_MESSAGE = 'SEND_TEXT_MESSAGE',
  ASSIGN_AGENT = 'ASSIGN_AGENT',
  ADD_TAG = 'ADD_TAG',
  RESOLVE_CONVERSATION = 'RESOLVE_CONVERSATION',
  SEND_INTERNAL_NOTIFICATION = 'SEND_INTERNAL_NOTIFICATION'
}

export interface AutomationCondition {
  field: string;
  operator: 'CONTAINS' | 'EQUALS' | 'STARTS_WITH' | 'HAS_TAG' | 'TIME_BETWEEN';
  value: string;
}

export interface AutomationAction {
  type: AutomationActionType;
  config: Record<string, unknown>;
}

export interface AutomationRule {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  trigger: AutomationTrigger;
  conditions: AutomationCondition[];
  actions: AutomationAction[];
  isActive: boolean;
  executionCount: number;
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------
// Subscriptions & Billing
// ------------------------------------------

export enum BillingPlanTier {
  STARTER = 'STARTER',
  GROWTH = 'GROWTH',
  ENTERPRISE = 'ENTERPRISE'
}

export enum BillingInterval {
  MONTHLY = 'MONTHLY',
  YEARLY = 'YEARLY'
}

export enum SubscriptionStatus {
  ACTIVE = 'ACTIVE',
  TRIALING = 'TRIALING',
  PAST_DUE = 'PAST_DUE',
  CANCELED = 'CANCELED',
  EXPIRED = 'EXPIRED'
}

export interface BillingPlan {
  id: string;
  tier: BillingPlanTier;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  maxWhatsAppAccounts: number;
  maxUsers: number;
  contactAllowance: number;
  campaignMonthlyLimit: number;
  hasApiAccess: boolean;
  hasSharedInbox: boolean;
  hasAutomations: boolean;
  hasAdvancedAnalytics: boolean;
  storageMbAllowance: number;
}

export interface OrganizationSubscription {
  id: string;
  organizationId: string;
  planId: string;
  plan?: BillingPlan;
  status: SubscriptionStatus;
  interval: BillingInterval;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  razorpaySubscriptionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  id: string;
  organizationId: string;
  amount: number;
  currency: string;
  status: 'PAID' | 'PENDING' | 'FAILED';
  invoiceNumber: string;
  invoicePdfUrl?: string;
  paidAt?: string;
  createdAt: string;
}

// ------------------------------------------
// Outbox & Asynchronous Queue Jobs
// ------------------------------------------

export enum JobType {
  SEND_INDIVIDUAL_MESSAGE = 'SEND_INDIVIDUAL_MESSAGE',
  PROCESS_CAMPAIGN_BATCH = 'PROCESS_CAMPAIGN_BATCH',
  PROCESS_WEBHOOK_EVENT = 'PROCESS_WEBHOOK_EVENT',
  SYNC_TEMPLATES = 'SYNC_TEMPLATES',
  RECONCILE_STATUS = 'RECONCILE_STATUS',
  PROCESS_DRIP_SEQUENCES = 'PROCESS_DRIP_SEQUENCES'
}

export enum JobStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  DEAD_LETTER = 'DEAD_LETTER'
}

export interface OutboxJob {
  id: string;
  organizationId: string;
  type: JobType;
  payload: Record<string, unknown>;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  idempotencyKey?: string;
  scheduledFor: string;
  lockedAt?: string;
  lockedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------
// WebSockets & Real-Time Events
// ------------------------------------------

export enum SocketEvent {
  NEW_MESSAGE = 'message:new',
  MESSAGE_STATUS_UPDATE = 'message:status',
  CONVERSATION_UPDATED = 'conversation:update',
  AGENT_ASSIGNED = 'conversation:assigned',
  CAMPAIGN_PROGRESS = 'campaign:progress',
  CALL_INCOMING = 'call:incoming',
  CALL_STATUS = 'call:status',
  BOT_HANDOFF = 'bot:handoff'
}

// ------------------------------------------
// Wave-2: AI Chatbot, Voice Calling & Connectors
// ------------------------------------------

export enum AiProviderMode {
  TALKNEX_BRAIN = 'TALKNEX_BRAIN',
  PLATFORM_DEFAULT = 'PLATFORM_DEFAULT',
  OPENAI_COMPATIBLE = 'OPENAI_COMPATIBLE',
  CUSTOM_WEBHOOK = 'CUSTOM_WEBHOOK'
}

export enum CallDirection {
  INBOUND = 'INBOUND',
  OUTBOUND = 'OUTBOUND'
}

export enum CallStatus {
  RINGING = 'RINGING',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  MISSED = 'MISSED',
  REJECTED = 'REJECTED',
  FAILED = 'FAILED'
}

export enum ConnectorProvider {
  SHOPIFY = 'SHOPIFY',
  WOOCOMMERCE = 'WOOCOMMERCE',
  MIRACLE_ERP = 'MIRACLE_ERP',
  INDIAMART = 'INDIAMART',
  RAZORPAY = 'RAZORPAY',
  CUSTOM_WEBHOOK = 'CUSTOM_WEBHOOK'
}

export type InteractiveKind =
  | 'REPLY_BUTTONS'
  | 'LIST_MENU'
  | 'LOCATION_REQUEST'
  | 'FLOW'
  | 'CALL_PERMISSION_REQUEST';

export interface InteractivePayloadConfig {
  kind: InteractiveKind;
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
}

export interface MetaLibraryTemplatePreset {
  id?: string;
  name: string;
  topic: string;
  category: TemplateCategory;
  language: string;
  header?: string;
  body: string;
  bodyParams?: string[];
  buttons?: Array<{ type: string; text: string; url?: string; phone_number?: string }>;
  useCase: string;
  source?: 'META_API' | 'CURATED_PRESET';
}

// ------------------------------------------
// API Envelope & Pagination
// ------------------------------------------

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    timestamp: string;
  };
}

// ------------------------------------------
// Super Admin Platform Metrics
// ------------------------------------------

export interface SuperAdminDashboardStats {
  totalUsers: number;
  activeOrganizations: number;
  activeSubscriptions: number;
  connectedWhatsAppAccounts: number;
  connectedPhoneNumbers: number;
  totalMessagesSent: number;
  deliveredMessages: number;
  failedMessages: number;
  activeCampaigns: number;
  mrrInr: number;
  queueHealth: {
    pendingJobs: number;
    processingJobs: number;
    failedJobs: number;
    deadLetterJobs: number;
  };
}

// ------------------------------------------
// Wave-3: Level-5 Security Fortress & AiSensy/Wati Parity Contracts
// ------------------------------------------

export enum ApiKeyScope {
  MESSAGES_SEND = 'messages:send',
  MESSAGES_READ = 'messages:read',
  CONTACTS_READ = 'contacts:read',
  CONTACTS_WRITE = 'contacts:write',
  TEMPLATES_READ = 'templates:read',
  TEMPLATES_WRITE = 'templates:write',
  CAMPAIGNS_WRITE = 'campaigns:write',
  WEBHOOKS_MANAGE = 'webhooks:manage',
  ANALYTICS_READ = 'analytics:read'
}

export const ALL_API_KEY_SCOPES: ApiKeyScope[] = [
  ApiKeyScope.MESSAGES_SEND,
  ApiKeyScope.MESSAGES_READ,
  ApiKeyScope.CONTACTS_READ,
  ApiKeyScope.CONTACTS_WRITE,
  ApiKeyScope.TEMPLATES_READ,
  ApiKeyScope.TEMPLATES_WRITE,
  ApiKeyScope.CAMPAIGNS_WRITE,
  ApiKeyScope.WEBHOOKS_MANAGE,
  ApiKeyScope.ANALYTICS_READ,
];

export enum SecurityAuditAction {
  LOGIN_SUCCESS = 'LOGIN_SUCCESS',
  LOGIN_FAILED = 'LOGIN_FAILED',
  LOGIN_LOCKOUT = 'LOGIN_LOCKOUT',
  REFRESH_REUSE_DETECTED = 'REFRESH_REUSE_DETECTED',
  TWO_FACTOR_ENABLED = 'TWO_FACTOR_ENABLED',
  TWO_FACTOR_DISABLED = 'TWO_FACTOR_DISABLED',
  TWO_FACTOR_FAILED = 'TWO_FACTOR_FAILED',
  PASSWORD_CHANGED = 'PASSWORD_CHANGED',
  PASSWORD_RESET_REQUESTED = 'PASSWORD_RESET_REQUESTED',
  PASSWORD_RESET_COMPLETED = 'PASSWORD_RESET_COMPLETED',
  SESSION_REVOKED = 'SESSION_REVOKED',
  ALL_SESSIONS_REVOKED = 'ALL_SESSIONS_REVOKED',
  API_KEY_CREATED = 'API_KEY_CREATED',
  API_KEY_REVOKED = 'API_KEY_REVOKED',
  API_KEY_SCOPE_DENIED = 'API_KEY_SCOPE_DENIED',
  WABA_CONNECTED = 'WABA_CONNECTED'
}

export enum RetargetFilterType {
  DELIVERED_NOT_READ = 'DELIVERED_NOT_READ',
  READ_NOT_REPLIED = 'READ_NOT_REPLIED',
  CLICKED_BUTTON = 'CLICKED_BUTTON',
  FAILED_RETRYABLE = 'FAILED_RETRYABLE'
}

export enum InboxAssignmentMode {
  MANUAL = 'MANUAL',
  ROUND_ROBIN = 'ROUND_ROBIN',
  LEAST_BUSY = 'LEAST_BUSY'
}

export enum DripTriggerType {
  NEW_CONTACT = 'NEW_CONTACT',
  TAG_ADDED = 'TAG_ADDED',
  CTWA_LEAD = 'CTWA_LEAD',
  KEYWORD = 'KEYWORD',
  MANUAL_ENROLL = 'MANUAL_ENROLL'
}

export type ChatbotFlowNodeType =
  | 'MESSAGE'
  | 'BUTTON_PROMPT'
  | 'LIST_PROMPT'
  | 'CAPTURE_ATTRIBUTE'
  | 'CONDITION_BRANCH'
  | 'RAZORPAY_LINK'
  | 'ASSIGN_AGENT';

export interface ChatbotFlowNode {
  id: string;
  type: ChatbotFlowNodeType;
  title: string;
  bodyText?: string;
  attributeKey?: string;
  buttons?: Array<{ id: string; title: string; nextNodeId?: string }>;
  conditionField?: string;
  conditionEquals?: string;
  trueNextNodeId?: string;
  falseNextNodeId?: string;
  paymentAmountInr?: number;
  paymentDescription?: string;
  nextNodeId?: string;
}

// ------------------------------------------
// Auth Portal Redirect Helpers (CWE-601 Safe)
// ------------------------------------------

export type AuthRedirectSurface = 'dashboard' | 'admin';

/**
 * Validate a post-login `?next=` target strictly against same-origin portal prefixes.
 * Blocks protocol-relative URLs (`//evil.com`), external schemes, backslashes, traversal,
 * control characters, cross-surface paths, and login-loop paths.
 */
export function resolveSafePostLoginPath(
  rawNext: string | null | undefined,
  surface: AuthRedirectSurface
): string {
  const rootPath = surface === 'admin' ? '/admin' : '/dashboard';
  const loginPath = `${rootPath}/login`;

  if (typeof rawNext !== 'string') return rootPath;
  const trimmed = rawNext.trim();
  if (!trimmed || trimmed.length > 512) return rootPath;

  // Reject control characters, backslashes, protocol-relative URLs, or explicit schemes
  if (
    /[\x00-\x1f\x7f\\]/.test(trimmed) ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('..')
  ) {
    return rootPath;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'https://convoza.local');
  } catch {
    return rootPath;
  }

  if (parsed.origin !== 'https://convoza.local') {
    return rootPath;
  }

  const normalizedPath = parsed.pathname;
  const inSurface =
    normalizedPath === rootPath || normalizedPath.startsWith(`${rootPath}/`);
  const isLoginLoop =
    normalizedPath === loginPath || normalizedPath.startsWith(`${loginPath}/`);

  if (!inSurface || isLoginLoop) {
    return rootPath;
  }

  return `${normalizedPath}${parsed.search}${parsed.hash}`;
}

/**
 * Build a login redirect URL that safely preserves the requested workspace/admin shortcut
 * via `?next=...` so users land directly on the target page after signing in.
 */
export function buildLoginRedirectWithNext(
  currentPathWithSearch: string | null | undefined,
  surface: AuthRedirectSurface
): string {
  const rootPath = surface === 'admin' ? '/admin' : '/dashboard';
  const loginPath = surface === 'admin' ? '/admin/login' : '/login';
  const safeTarget = resolveSafePostLoginPath(currentPathWithSearch, surface);

  if (safeTarget === rootPath) {
    return loginPath;
  }
  return `${loginPath}?next=${encodeURIComponent(safeTarget)}`;
}



