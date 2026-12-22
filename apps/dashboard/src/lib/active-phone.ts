'use client';

export const ACTIVE_PHONE_STORAGE_KEY = 'convoza_active_phone_id';
export const ACTIVE_PHONE_EVENT = 'convoza:phone-changed';
export const WHATSAPP_ACCOUNTS_CHANGED_EVENT = 'convoza:whatsapp-accounts-changed';

export interface ActivePhoneOption {
  id: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  verifiedName: string;
  qualityRating?: string;
  messagingLimitTier?: string;
  codeVerificationStatus?: string;
  isCoexistence?: boolean;
  callingEnabled?: boolean;
}

export function extractConnectedPhones(accounts: any[]): ActivePhoneOption[] {
  if (!Array.isArray(accounts)) return [];
  return accounts
    .filter((a: any) => {
      const status = String(a?.status || 'CONNECTED').toUpperCase();
      return status !== 'DISCONNECTED' && status !== 'REVOKED';
    })
    .flatMap((a: any) =>
      (Array.isArray(a?.phoneNumbers) ? a.phoneNumbers : []).map((p: any) => ({
        id: p.id,
        phoneNumberId: p.phoneNumberId,
        displayPhoneNumber: p.displayPhoneNumber,
        verifiedName: p.verifiedName || a.name || 'WhatsApp Business',
        qualityRating: p.qualityRating,
        messagingLimitTier: p.messagingLimitTier,
        codeVerificationStatus: p.codeVerificationStatus,
        isCoexistence: Boolean(p.isCoexistence),
        callingEnabled: Boolean(p.callingEnabled),
      }))
    );
}

export function notifyWhatsAppAccountsChanged(accounts?: any[]): void {
  if (typeof window === 'undefined') return;
  if (Array.isArray(accounts)) {
    const phones = extractConnectedPhones(accounts);
    const current = getStoredActivePhoneId();
    if (current !== 'ALL' && !phones.some((p) => p.phoneNumberId === current)) {
      setStoredActivePhoneId('ALL');
    }
  }
  window.dispatchEvent(
    new CustomEvent(WHATSAPP_ACCOUNTS_CHANGED_EVENT, {
      detail: { accounts: Array.isArray(accounts) ? accounts : undefined },
    })
  );
}

export function getStoredActivePhoneId(): string {
  if (typeof window === 'undefined') return 'ALL';
  return localStorage.getItem(ACTIVE_PHONE_STORAGE_KEY) || 'ALL';
}

export function setStoredActivePhoneId(phoneNumberId: string): void {
  if (typeof window === 'undefined') return;
  const val = phoneNumberId && phoneNumberId.trim() ? phoneNumberId.trim() : 'ALL';
  localStorage.setItem(ACTIVE_PHONE_STORAGE_KEY, val);
  window.dispatchEvent(new CustomEvent(ACTIVE_PHONE_EVENT, { detail: { phoneNumberId: val } }));
}

export function formatQualityLabel(rating?: string | null): {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'sky';
  helper: string;
} {
  const r = String(rating || '').toUpperCase();
  if (r === 'GREEN') {
    return {
      label: 'High Quality',
      tone: 'emerald',
      helper: 'Healthy customer engagement and low block rate',
    };
  }
  if (r === 'YELLOW') {
    return {
      label: 'Medium Quality',
      tone: 'amber',
      helper: 'Keep messages relevant to return to High Quality',
    };
  }
  if (r === 'RED') {
    return {
      label: 'Low Quality',
      tone: 'rose',
      helper: 'Pause cold broadcasts until customer replies improve',
    };
  }
  return {
    label: 'New • Warming Up',
    tone: 'sky',
    helper: 'Builds rating automatically as customers reply',
  };
}

export function formatTierLabel(tier?: string | null): string {
  const t = String(tier || '').toUpperCase();
  if (t === 'TIER_50') return '50 / day';
  if (t === 'TIER_250') return '250 / day';
  if (t === 'TIER_1K') return '1,000 / day';
  if (t === 'TIER_10K') return '10,000 / day';
  if (t === 'TIER_100K') return '100,000 / day';
  if (t === 'TIER_UNLIMITED') return 'Unlimited / day';
  return t || '250 / day';
}

export function formatConnectionStatus(
  codeStatus?: string | null,
  isCoexistence?: boolean
): {
  label: string;
  tone: 'emerald' | 'amber';
  helper: string;
} {
  const s = String(codeStatus || '').toUpperCase();
  if (isCoexistence || s === 'COEXISTENCE_CONNECTED') {
    return {
      label: 'Connected',
      tone: 'emerald',
      helper: 'Live with your mobile WhatsApp Business app synced',
    };
  }
  if (s === 'CONNECTED' || s === 'VERIFIED' || s === 'EXPIRED' || s === 'NOT_VERIFIED' || !s) {
    return {
      label: 'Connected',
      tone: 'emerald',
      helper: 'Connected and active on Official Meta WhatsApp',
    };
  }
  return {
    label: s,
    tone: 'amber',
    helper: 'Check Meta WhatsApp Manager for status updates',
  };
}
